import { describe, expect, it } from 'vitest';
import { SIMILAR_DAMAGE_GROUPS } from '@/config/constants';
import type { User } from '@/domain/types';
import type { AiService } from '@/infrastructure/ai/contracts';
import { StubAiService } from '@/infrastructure/ai/stub-ai-service';
import {
  triggerAiAfterReportSaved,
  triggerAiAfterReporterAdded,
  triggerAiAfterVerified,
} from '@/infrastructure/ai/hooks';
import { InMemoryKasusRepository } from '@/infrastructure/repositories/in-memory-kasus-repository';

function seedBaseUsers(repo: InMemoryKasusRepository): {
  warga1: User;
  warga2: User;
  koordinator: User;
} {
  const now = '2026-12-10T00:00:00.000Z';
  const warga1: User = {
    id: 'w-1',
    phone: '+628110000011',
    email: null,
    displayName: '   ', // sengaja kosong untuk uji fallback "Warga" (FR-02)
    role: 'warga',
    consentAcceptedAt: now,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  const warga2: User = {
    ...warga1,
    id: 'w-2',
    phone: '+628110000012',
    displayName: 'Siti',
  };
  const koordinator: User = {
    id: 'boss-1',
    phone: null,
    email: 'boss@laporrw.local',
    displayName: 'Ketua RW',
    role: 'koordinator',
    consentAcceptedAt: now,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  repo.seedUser(warga1);
  repo.seedUser(warga2);
  repo.seedUser(koordinator);
  return { warga1, warga2, koordinator };
}

const stubAi = new StubAiService();

describe('Repository, AI Hooks, FR-65 Manual Lock & Public Privacy', () => {
  it('mencari kasus aktif terdekat, mendukung link/unlink, dan menghitung distinct reporter', async () => {
    const repo = new InMemoryKasusRepository();
    const { warga1, warga2, koordinator } = seedBaseUsers(repo);

    const k1 = await repo.createKasus({
      damageType: 'jalan_rusak',
      lat: -6.2005,
      lng: 106.7825,
    });
    await repo.createLaporan({
      kasusId: k1.id,
      reporterId: warga1.id,
      damageType: 'jalan_rusak',
      description: 'Lubang pertama',
      lat: -6.2005,
      lng: 106.7825,
    });

    const k2 = await repo.createKasus({
      damageType: 'jalan_rusak',
      lat: -6.20055,
      lng: 106.78255,
    });
    const lp2 = await repo.createLaporan({
      kasusId: k2.id,
      reporterId: warga2.id,
      damageType: 'jalan_rusak',
      description: 'Lubang kedua dekat sekali',
      lat: -6.20055,
      lng: 106.78255,
    });

    // Satu warga melapor ulang ke k1: distinctReporters setelah link harus tetap 2 (bukan 3)
    await repo.createLaporan({
      kasusId: k1.id,
      reporterId: warga1.id,
      damageType: 'jalan_rusak',
      description: 'Susulan dari warga yang sama',
      lat: -6.2005,
      lng: 106.7825,
    });

    const near = await repo.findActiveKasusNear(
      -6.20055,
      106.78255,
      50,
      SIMILAR_DAMAGE_GROUPS.jalan_rusak,
    );
    expect(near.map((c) => c.kasusId)).toContain(k1.id);

    await repo.linkLaporan(lp2.id, k1.id, { similarityScore: 0.9, reason: 'Duplikat' });
    expect((await repo.getKasusById(k1.id))?.distinctReporters).toBe(2);
    expect((await repo.listLaporanByReporter(warga2.id))[0]?.wasMerged).toBe(true);

    // Non-koordinator tidak boleh memisahkan laporan
    await expect(repo.unlinkLaporan(lp2.id, warga1.id, 'Salah')).rejects.toThrow();

    const splitKasusId = await repo.unlinkLaporan(lp2.id, koordinator.id, 'Lubang berbeda blok');
    expect(splitKasusId).not.toBe(k1.id);
    expect((await repo.getKasusById(k1.id))?.distinctReporters).toBe(1);
    expect((await repo.getKasusById(splitKasusId))?.distinctReporters).toBe(1);
    expect((await repo.listLaporanByReporter(warga2.id))[0]?.wasMerged).toBe(false);

    // Tidak boleh memisahkan satu-satunya laporan pada sebuah kasus (mencegah kasus kosong 0 laporan)
    await expect(
      repo.unlinkLaporan(lp2.id, koordinator.id, 'Coba split ulang'),
    ).rejects.toThrow(/satu-satunya/);
  });

  it('mengabaikan kasusId halusinasi AI di luar kandidat dan tetap menghitung skor urgensi laporan baru', async () => {
    const repo = new InMemoryKasusRepository();
    const { warga1, warga2 } = seedBaseUsers(repo);

    const k1 = await repo.createKasus({
      damageType: 'jalan_rusak',
      lat: -6.2005,
      lng: 106.7825,
    });
    await repo.createLaporan({
      kasusId: k1.id,
      reporterId: warga1.id,
      damageType: 'jalan_rusak',
      description: 'Lubang satu',
      lat: -6.2005,
      lng: 106.7825,
    });

    const k2 = await repo.createKasus({
      damageType: 'jalan_rusak',
      lat: -6.20052,
      lng: 106.78252,
    });
    const lp2 = await repo.createLaporan({
      kasusId: k2.id,
      reporterId: warga2.id,
      damageType: 'jalan_rusak',
      description: 'Lubang dua dengan prompt injection',
      lat: -6.20052,
      lng: 106.78252,
    });

    const injectedAi: AiService = {
      async checkDuplicate() {
        return {
          verdict: 'merge',
          kasusId: 'KS-9999', // bukan bagian dari kandidat sekitar
          confidence: 0.99,
          reason: 'Halusinasi AI',
          model: 'mock-claude',
          latencyMs: 10,
          inputTokens: 10,
          outputTokens: 10,
          estimatedCostUsd: 0.0001,
          usedFallback: false,
          valid: true,
          errorCode: null,
          aiAnswer: 'same',
        };
      },
      async scoreUrgency() {
        return {
          score: 65,
          label: 'P2',
          reason: 'Urgensi tetap dihitung meski kandidat ditolak',
          source: 'ai',
          dangerScore: 70,
          estimatedSeverity: 3,
          model: 'mock-claude',
          latencyMs: 10,
          inputTokens: 10,
          outputTokens: 10,
          estimatedCostUsd: 0.0001,
          usedFallback: false,
          valid: true,
          errorCode: null,
        };
      },
      explainSchedule: () => stubAi.explainSchedule(),
      summariseHotspots: (input) => stubAi.summariseHotspots(input),
    };

    const res = await triggerAiAfterReportSaved({
      laporanId: lp2.id,
      kasusId: k2.id,
      deps: { repo, aiRuns: repo, aiService: injectedAi },
    });
    expect(res.finalKasusId).toBe(k2.id);
    expect((await repo.getKasusById(k2.id))?.priorityScore).toBe(65);
  });

  it('melindungi prioritas manual dari timpaan AI (FR-65) dan melakukan fallback aman saat AI gagal (NFR-07)', async () => {
    const repo = new InMemoryKasusRepository();
    const { warga1, warga2 } = seedBaseUsers(repo);

    const k1 = await repo.createKasus({
      damageType: 'saluran_tersumbat',
      lat: -6.2045,
      lng: 106.779,
    });
    await repo.createLaporan({
      kasusId: k1.id,
      reporterId: warga1.id,
      damageType: 'saluran_tersumbat',
      description: 'Got tersumbat di Gang Melati',
      lat: -6.2045,
      lng: 106.779,
    });

    // Kasus ke-2 berjarak < 30 m dengan AI error -> fallback menandai possible_duplicate tanpa auto-merge
    const k2 = await repo.createKasus({
      damageType: 'saluran_tersumbat',
      lat: -6.20455,
      lng: 106.77905,
    });
    const lp2 = await repo.createLaporan({
      kasusId: k2.id,
      reporterId: warga2.id,
      damageType: 'saluran_tersumbat',
      description: 'Got meluap di Gang Melati',
      lat: -6.20455,
      lng: 106.77905,
    });

    const failingAi: AiService = {
      async checkDuplicate() {
        throw new Error('ANTHROPIC_TIMEOUT');
      },
      async scoreUrgency() {
        throw new Error('ANTHROPIC_QUOTA_EXCEEDED');
      },
      explainSchedule: () => stubAi.explainSchedule(),
      summariseHotspots: (input) => stubAi.summariseHotspots(input),
    };

    const hookResult = await triggerAiAfterReportSaved({
      laporanId: lp2.id,
      kasusId: k2.id,
      deps: { repo, aiRuns: repo, aiService: failingAi },
    });

    expect(hookResult.finalKasusId).toBe(k2.id);
    const updatedK2 = await repo.getKasusById(k2.id);
    expect(updatedK2?.duplicateFlag).toBe('possible_duplicate');
    expect(updatedK2?.possibleDuplicateOf).toBe(k1.id);
    expect(updatedK2?.prioritySource).toBe('baseline');
    expect(updatedK2?.priorityScore).toBeGreaterThan(0);

    const runs = await repo.listAiRunsByKasus(k2.id);
    expect(runs).toHaveLength(2);
    expect(runs.every((r) => !r.valid && r.usedFallback)).toBe(true);

    // Uji FR-65: koordinator override ke P1 (95), hook AI sesudahnya tidak boleh menimpa
    await repo.setPriority(k2.id, 95, 'P1', 'Dekat sekolah PAUD', 'manual');
    const blocked = await repo.setPriority(k2.id, 20, 'P4', 'AI coba timpa', 'ai');
    expect(blocked.updated).toBe(false);
    expect(blocked.skipReason).toBe('locked_by_manual_override');

    await triggerAiAfterVerified({ kasusId: k2.id, deps: { repo, aiRuns: repo } });
    await triggerAiAfterReporterAdded({ kasusId: k2.id, deps: { repo, aiRuns: repo } });
    expect((await repo.getKasusById(k2.id))?.priorityScore).toBe(95);
  });

  it('menyembunyikan PII, GPS petugas, biaya estimasi, dan foto hidden_by_boss dari DTO publik', async () => {
    const repo = new InMemoryKasusRepository();
    const { warga1 } = seedBaseUsers(repo);

    const k1 = await repo.createKasus({
      damageType: 'jalan_rusak',
      lat: -6.2005,
      lng: 106.7825,
    });
    const lp1 = await repo.createLaporan({
      kasusId: k1.id,
      reporterId: warga1.id,
      damageType: 'jalan_rusak',
      description: 'Jalan retak di depan warung',
      lat: -6.2005,
      lng: 106.7825,
    });
    const visibleBukti = await repo.addBukti({
      kasusId: k1.id,
      laporanId: lp1.id,
      stage: 'laporan',
      mediaKind: 'photo',
      mimeType: 'image/jpeg',
      storagePath: 'laporan/w-1/visible.jpg',
      sizeBytes: 1200,
      exifStripped: true,
      uploadedBy: warga1.id,
    });
    const hiddenBukti = await repo.addBukti({
      kasusId: k1.id,
      laporanId: lp1.id,
      stage: 'laporan',
      mediaKind: 'photo',
      mimeType: 'image/jpeg',
      storagePath: 'laporan/w-1/hidden-plate.jpg',
      sizeBytes: 1200,
      exifStripped: true,
      uploadedBy: warga1.id,
    });
    repo.hideBuktiForTest(hiddenBukti.id, 'Tampak plat nomor kendaraan');
    await repo.addStatusEvent({
      kasusId: k1.id,
      fromStatus: null,
      toStatus: 'DILAPORKAN',
      actorId: warga1.id,
      actorRole: 'warga',
      note: 'Laporan masuk',
    });
    repo.seedVerifikasi({
      id: 'v-1',
      kasusId: k1.id,
      petugasId: 'p-1',
      arrivedLat: -6.2009,
      arrivedLng: 106.7829,
      distanceMeters: 45,
      gpsWarningFlag: false,
      severity: 3,
      estimatedDurationHours: 4,
      isValid: true,
      rejectedReason: null,
      notes: 'Terverifikasi',
      verifiedAt: '2026-12-10T01:00:00.000Z',
    });
    repo.seedPenilaian({
      id: 'n-1',
      kasusId: k1.id,
      petugasId: 'p-1',
      estimatedDurationHours: 4,
      estimatedCostIdr: 750000,
      materialsNeeded: 'Aspal dingin 2 sak',
      crewSizeNeeded: 2,
      notes: 'Butuh penutupan sementara',
      actualDurationHours: null,
      actualCostIdr: null,
      assessedAt: '2026-12-10T02:00:00.000Z',
    });

    const detail = await repo.getPublicKasusDetail(k1.id);
    expect(detail).not.toBeNull();
    expect(detail?.reports[0]?.reporterName).toBe('Warga');
    expect(detail?.evidence.map((e) => e.id)).toEqual([visibleBukti.id]);

    const serialized = JSON.stringify(detail);
    expect(serialized).not.toContain('+628110000011');
    expect(serialized).not.toContain('750000');
    expect(serialized).not.toContain('-6.2009');
    expect(serialized).not.toContain('arrivedLat');
    expect(serialized).not.toContain('estimatedCostIdr');
    expect(serialized).not.toContain('actorId');
    expect(serialized).not.toContain('hidden-plate.jpg');
  });
});
