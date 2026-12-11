import { describe, expect, it } from 'vitest';
import {
  confirmDuplicateMergeUseCase,
  dismissDuplicateUseCase,
  overridePriorityUseCase,
  splitLaporanUseCase,
  type CorrectionDeps,
} from '@/application/coordinator-corrections';
import { ClaudeAiService } from '@/infrastructure/ai/claude-ai-service';
import { triggerAiRescore } from '@/infrastructure/ai/hooks';
import { InMemoryKasusRepository } from '@/infrastructure/repositories/in-memory-kasus-repository';
import { ALWAYS_WITHIN_BUDGET, FAKE_IMAGES, FakeLlm, json, makeUser } from '../helpers/fake-llm';

const KOORDINATOR = makeUser('koor-1', 'koordinator');
const PETUGAS = makeUser('petugas-1', 'petugas');

function setup() {
  const repo = new InMemoryKasusRepository();
  for (const user of [KOORDINATOR, PETUGAS, makeUser('warga-a', 'warga'), makeUser('warga-b', 'warga')]) repo.seedUser(user);
  const background: Array<() => Promise<void>> = [];
  const deps: CorrectionDeps = {
    repo,
    aiRuns: repo,
    corrections: repo,
    scheduleBackground: (task) => background.push(task),
  };
  return { repo, deps, background };
}

async function seedKasus(repo: InMemoryKasusRepository, reporterId: string, lat = -6.2005) {
  const kasus = await repo.createKasus({ damageType: 'jalan_rusak', lat, lng: 106.7825, priorityScore: 40, priorityLabel: 'P3' });
  const laporan = await repo.createLaporan({ kasusId: kasus.id, reporterId, damageType: 'jalan_rusak', description: 'Lubang', lat, lng: 106.7825 });
  return { kasus, laporan };
}

describe('Koreksi prioritas oleh koordinator (FR-44, FR-65)', () => {
  it('menetapkan label manual, mencatat koreksi, dan AI tidak pernah menimpanya', async () => {
    const { repo, deps } = setup();
    const { kasus } = await seedKasus(repo, 'warga-a');

    const result = await overridePriorityUseCase(
      { actor: KOORDINATOR, kasusId: kasus.id, label: 'P1', reason: 'Dekat sekolah, banyak anak lewat' },
      deps,
    );
    expect(result).toEqual({ kasusId: kasus.id, label: 'P1', score: 75 });
    expect(await repo.getKasusById(kasus.id)).toMatchObject({ priorityLabel: 'P1', prioritySource: 'manual', priorityLockedManual: true });

    const [correction] = await repo.listCorrectionsByKasus(kasus.id);
    expect(correction).toMatchObject({ kind: 'priority_override', actorId: KOORDINATOR.id, before: 'P3 (skor 40, baseline)', after: 'P1 (skor 75, manual)' });

    // AI menilai rendah, tetapi prioritas manual tetap (FR-65)
    const llm = new FakeLlm([json({ danger: 5, severity_guess: 1, reason: 'Retak kecil' })]);
    await triggerAiRescore({ kasusId: kasus.id, deps: { repo, aiRuns: repo, aiService: new ClaudeAiService({ llm, images: FAKE_IMAGES, budget: ALWAYS_WITHIN_BUDGET }) } });
    expect(llm.calls).toHaveLength(0);
    expect((await repo.getKasusById(kasus.id))?.priorityLabel).toBe('P1');
  });

  it('menolak peran selain koordinator dan alasan kosong', async () => {
    const { repo, deps } = setup();
    const { kasus } = await seedKasus(repo, 'warga-a');
    await expect(
      overridePriorityUseCase({ actor: PETUGAS, kasusId: kasus.id, label: 'P1', reason: 'Mendesak' }, deps),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', status: 403 });
    await expect(
      overridePriorityUseCase({ actor: KOORDINATOR, kasusId: kasus.id, label: 'P1', reason: '  ' }, deps),
    ).rejects.toMatchObject({ code: 'REASON_REQUIRED', status: 400 });
    await expect(
      overridePriorityUseCase({ actor: KOORDINATOR, kasusId: 'KS-9999', label: 'P1', reason: 'Mendesak' }, deps),
    ).rejects.toMatchObject({ code: 'KASUS_NOT_FOUND', status: 404 });
  });
});

describe('Koreksi kemungkinan duplikat dan pemisahan (FR-44, FR-61)', () => {
  it('konfirmasi gabung: laporan pindah ke kasus tujuan, pelapor dihitung ulang, koreksi dicatat, prioritas dijadwalkan ulang', async () => {
    const { repo, deps, background } = setup();
    const a = await seedKasus(repo, 'warga-a');
    const b = await seedKasus(repo, 'warga-b', -6.20052);
    await repo.markPossibleDuplicate(b.kasus.id, a.kasus.id);

    const result = await confirmDuplicateMergeUseCase({ actor: KOORDINATOR, kasusId: b.kasus.id, reason: 'Foto menunjukkan lubang yang sama' }, deps);
    expect(result).toEqual({ kasusId: b.kasus.id, targetKasusId: a.kasus.id, mergedLaporanIds: [b.laporan.id] });
    expect((await repo.getKasusById(a.kasus.id))?.distinctReporters).toBe(2);
    expect((await repo.listCorrectionsByKasus(a.kasus.id))[0]).toMatchObject({ kind: 'duplicate_merged', targetKasusId: a.kasus.id });

    expect(background).toHaveLength(1);
    await background[0]!();
    expect((await repo.listAiRunsByKasus(a.kasus.id)).map((r) => r.feature)).toEqual(['urgency']);
  });

  it('tidak bisa menggabung ke dirinya sendiri atau tanpa tujuan', async () => {
    const { repo, deps } = setup();
    const a = await seedKasus(repo, 'warga-a');
    await expect(
      confirmDuplicateMergeUseCase({ actor: KOORDINATOR, kasusId: a.kasus.id, reason: 'Sama' }, deps),
    ).rejects.toMatchObject({ code: 'NO_DUPLICATE_TARGET' });
    await expect(
      confirmDuplicateMergeUseCase({ actor: KOORDINATOR, kasusId: a.kasus.id, targetKasusId: a.kasus.id, reason: 'Sama' }, deps),
    ).rejects.toMatchObject({ code: 'INVALID_DUPLICATE_TARGET' });
  });

  it('bukan duplikat: tanda dari AI dihapus dan keputusan dicatat', async () => {
    const { repo, deps } = setup();
    const a = await seedKasus(repo, 'warga-a');
    const b = await seedKasus(repo, 'warga-b', -6.20052);
    await repo.markPossibleDuplicate(b.kasus.id, a.kasus.id);

    await dismissDuplicateUseCase({ actor: KOORDINATOR, kasusId: b.kasus.id, reason: 'Lubang berbeda, beda sisi jalan' }, deps);
    expect(await repo.getKasusById(b.kasus.id)).toMatchObject({ possibleDuplicateOf: null, duplicateFlag: 'none' });
    expect((await repo.listCorrectionsByKasus(b.kasus.id))[0]).toMatchObject({ kind: 'duplicate_dismissed', targetKasusId: a.kasus.id });

    await expect(
      dismissDuplicateUseCase({ actor: KOORDINATOR, kasusId: b.kasus.id, reason: 'Lagi' }, deps),
    ).rejects.toMatchObject({ code: 'NOT_POSSIBLE_DUPLICATE', status: 409 });
  });

  it('pisahkan laporan yang salah digabung menjadi kasus baru dan hitung ulang kedua kasus', async () => {
    const { repo, deps, background } = setup();
    const a = await seedKasus(repo, 'warga-a');
    const b = await seedKasus(repo, 'warga-b', -6.20052);
    await repo.linkLaporan(b.laporan.id, a.kasus.id, { similarityScore: 0.9, reason: 'AI: sama' });

    const result = await splitLaporanUseCase(
      { actor: KOORDINATOR, kasusId: a.kasus.id, laporanId: b.laporan.id, reason: 'Ternyata lubang lain di seberang jalan' },
      deps,
    );
    expect(result.newKasusId).not.toBe(a.kasus.id);
    expect((await repo.getKasusById(a.kasus.id))?.distinctReporters).toBe(1);
    expect((await repo.getKasusById(result.newKasusId))?.distinctReporters).toBe(1);
    expect((await repo.listCorrectionsByKasus(a.kasus.id))[0]).toMatchObject({ kind: 'laporan_split', laporanId: b.laporan.id, targetKasusId: result.newKasusId });

    await background[0]!();
    expect((await repo.listAiRunsByKasus(result.newKasusId)).map((r) => r.feature)).toEqual(['urgency']);
  });

  it('menolak memisahkan laporan satu-satunya atau laporan dari kasus lain', async () => {
    const { repo, deps } = setup();
    const a = await seedKasus(repo, 'warga-a');
    const b = await seedKasus(repo, 'warga-b', -6.20052);
    await expect(
      splitLaporanUseCase({ actor: KOORDINATOR, kasusId: a.kasus.id, laporanId: a.laporan.id, reason: 'Coba pisah' }, deps),
    ).rejects.toMatchObject({ code: 'SPLIT_NOT_ALLOWED', status: 409 });
    await expect(
      splitLaporanUseCase({ actor: KOORDINATOR, kasusId: a.kasus.id, laporanId: b.laporan.id, reason: 'Coba pisah' }, deps),
    ).rejects.toMatchObject({ code: 'LAPORAN_NOT_IN_KASUS', status: 404 });
  });
});
