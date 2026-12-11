import { describe, expect, it } from 'vitest';
import { ClaudeAiService } from '@/infrastructure/ai/claude-ai-service';
import { triggerAiAfterReportSaved } from '@/infrastructure/ai/hooks';
import { InMemoryKasusRepository } from '@/infrastructure/repositories/in-memory-kasus-repository';
import { ALWAYS_WITHIN_BUDGET, FAKE_IMAGES, FakeLlm, imageCount, json, makeUser, textOf } from '../helpers/fake-llm';

/**
 * Uji integrasi: hook setelah laporan tersimpan + ClaudeAiService (model tiruan) + repositori di memori.
 * Memeriksa alur FR-61 -> FR-60 dan log ai_runs tanpa data pribadi.
 */

async function seedReport(repo: InMemoryKasusRepository, reporterId: string, lat: number, lng: number, description: string) {
  const kasus = await repo.createKasus({ damageType: 'jalan_rusak', lat, lng });
  const laporan = await repo.createLaporan({ kasusId: kasus.id, reporterId, damageType: 'jalan_rusak', description, lat, lng });
  await repo.addBukti({
    kasusId: kasus.id,
    laporanId: laporan.id,
    stage: 'laporan',
    mediaKind: 'photo',
    mimeType: 'image/jpeg',
    storagePath: `${reporterId}/${laporan.id}.jpg`,
    sizeBytes: 1000,
    exifStripped: true,
    uploadedBy: reporterId,
  });
  await repo.addBukti({
    kasusId: kasus.id,
    laporanId: laporan.id,
    stage: 'laporan',
    mediaKind: 'video',
    mimeType: 'video/mp4',
    storagePath: `${reporterId}/${laporan.id}.mp4`,
    sizeBytes: 5000,
    durationSeconds: 10,
    exifStripped: false,
    uploadedBy: reporterId,
  });
  return { kasus, laporan };
}

function setup() {
  const repo = new InMemoryKasusRepository();
  for (const id of ['warga-a', 'warga-b']) repo.seedUser(makeUser(id, 'warga', `+62811000${id.length}`));
  return repo;
}

describe('Hook AI setelah laporan tersimpan, dengan ClaudeAiService', () => {
  it('same + high: laporan ditautkan, pelapor berbeda dihitung, prioritas dihitung ulang dari AI, dan dua run tercatat', async () => {
    const repo = setup();
    const first = await seedReport(repo, 'warga-a', -6.2005, 106.7825, 'Lubang dalam di tikungan blok C');
    const second = await seedReport(repo, 'warga-b', -6.20052, 106.78252, 'Lubang besar tikungan blok C');

    const llm = new FakeLlm([
      json({ answer: 'same', confidence: 'high', matched_kasus_id: first.kasus.id, reason: 'Lubang yang sama di tikungan blok C' }),
      json({ danger: 80, severity_guess: 3, reason: 'Lubang dalam di tikungan, 2 warga melapor' }),
    ]);
    const aiService = new ClaudeAiService({ llm, images: FAKE_IMAGES, budget: ALWAYS_WITHIN_BUDGET });

    const result = await triggerAiAfterReportSaved({
      laporanId: second.laporan.id,
      kasusId: second.kasus.id,
      deps: { repo, aiRuns: repo, aiService },
    });

    expect(result.finalKasusId).toBe(first.kasus.id);
    const merged = await repo.getKasusById(first.kasus.id);
    expect(merged?.distinctReporters).toBe(2);
    expect(merged?.prioritySource).toBe('ai');
    expect(merged?.priorityReason).toBe('Lubang dalam di tikungan, 2 warga melapor');

    // Hanya foto yang dikirim ke AI (video tidak): 1 foto laporan baru + 1 foto kandidat
    expect(imageCount(llm.calls[0]!)).toBe(2);
    expect(textOf(llm.calls[0]!)).not.toContain('+62');

    const runs = await repo.listAiRunsByKasus(second.kasus.id);
    expect(runs.map((r) => r.feature)).toEqual(['duplicate']);
    const urgencyRuns = await repo.listAiRunsByKasus(first.kasus.id);
    expect(urgencyRuns.map((r) => r.feature)).toEqual(['urgency']);
    expect(urgencyRuns[0]).toMatchObject({ valid: true, usedFallback: false, model: 'claude-opus-5-5' });
  });

  it('warga yang sama melapor dua kali: nomor HP dihitung sekali per kasus', async () => {
    const repo = setup();
    const first = await seedReport(repo, 'warga-a', -6.2005, 106.7825, 'Lubang di tikungan');
    const again = await seedReport(repo, 'warga-a', -6.20051, 106.78251, 'Lubang di tikungan masih ada');

    const llm = new FakeLlm([
      json({ answer: 'same', confidence: 'high', matched_kasus_id: first.kasus.id, reason: 'Lubang sama' }),
      json({ danger: 60, severity_guess: 2, reason: 'Lubang di tikungan' }),
    ]);
    await triggerAiAfterReportSaved({
      laporanId: again.laporan.id,
      kasusId: again.kasus.id,
      deps: { repo, aiRuns: repo, aiService: new ClaudeAiService({ llm, images: FAKE_IMAGES, budget: ALWAYS_WITHIN_BUDGET }) },
    });

    expect((await repo.getKasusById(first.kasus.id))?.distinctReporters).toBe(1);
    expect(await repo.listLaporanByKasusId(first.kasus.id)).toHaveLength(2);
  });

  it('unclear: kasus baru ditandai kemungkinan duplikat untuk koordinator, tanpa penautan', async () => {
    const repo = setup();
    const first = await seedReport(repo, 'warga-a', -6.2005, 106.7825, 'Lubang di tikungan');
    const second = await seedReport(repo, 'warga-b', -6.20052, 106.78252, 'Jalan rusak dekat tikungan');

    const llm = new FakeLlm([
      json({ answer: 'unclear', confidence: 'medium', matched_kasus_id: first.kasus.id, reason: 'Foto mirip tapi sudut berbeda' }),
      json({ danger: 50, severity_guess: 2, reason: 'Jalan rusak sedang' }),
    ]);
    const result = await triggerAiAfterReportSaved({
      laporanId: second.laporan.id,
      kasusId: second.kasus.id,
      deps: { repo, aiRuns: repo, aiService: new ClaudeAiService({ llm, images: FAKE_IMAGES, budget: ALWAYS_WITHIN_BUDGET }) },
    });

    expect(result.finalKasusId).toBe(second.kasus.id);
    const flagged = await repo.getKasusById(second.kasus.id);
    expect(flagged).toMatchObject({ possibleDuplicateOf: first.kasus.id, duplicateFlag: 'possible_duplicate', distinctReporters: 1 });
  });
});
