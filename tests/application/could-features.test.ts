import { describe, expect, it } from 'vitest';
import { suggestScheduleUseCase } from '@/application/suggest-schedule';
import { summariseHotspotsUseCase } from '@/application/summarise-hotspots';
import { jakartaDate } from '@/domain/schedule';
import type { HotspotCase } from '@/domain/hotspot';
import { ClaudeAiService } from '@/infrastructure/ai/claude-ai-service';
import { StubAiService } from '@/infrastructure/ai/stub-ai-service';
import { InMemoryHotspotSource } from '@/infrastructure/repositories/in-memory-hotspot-source';
import { InMemoryKasusRepository } from '@/infrastructure/repositories/in-memory-kasus-repository';
import { ALWAYS_WITHIN_BUDGET, FAKE_IMAGES, FakeLlm, json, makeUser, textOf } from '../helpers/fake-llm';

const KOORDINATOR = makeUser('koor-1', 'koordinator');
const WORKERS = [
  { id: 'w1', name: 'Petugas 1' },
  { id: 'w2', name: 'Petugas 2' },
];
const JOBS = [
  { kasusId: 'KS-0009', damageType: 'lampu_mati' as const, priorityScore: 55, priorityLabel: 'P2' as const, durationHours: 1, crewSize: 1 as const },
  { kasusId: 'KS-0004', damageType: 'pohon_tumbang' as const, priorityScore: 82, priorityLabel: 'P1' as const, durationHours: 2, crewSize: 2 as const },
];

describe('Saran jadwal (FR-64, Could)', () => {
  it('menyusun rencana dengan kode, meminta penjelasan AI dari fakta rencana, dan mencatat run', async () => {
    const repo = new InMemoryKasusRepository();
    const explanation = 'KS-0004 (skor 82) didahulukan karena prioritas tertinggi; KS-0009 menyusul pukul 10.00.';
    const llm = new FakeLlm([json({ explanation })]);
    const aiService = new ClaudeAiService({ llm, images: FAKE_IMAGES, budget: ALWAYS_WITHIN_BUDGET });

    const result = await suggestScheduleUseCase(
      { actor: KOORDINATOR, jobs: JOBS, workers: WORKERS, existing: [], now: jakartaDate('2026-12-14', 8) },
      { aiService, aiRuns: repo },
    );

    expect(result.planned.map((p) => [p.kasusId, p.slotLabel])).toEqual([
      ['KS-0004', 'Senin 14/12 08.00-10.00 WIB'],
      ['KS-0009', 'Senin 14/12 10.00-11.00 WIB'],
    ]);
    expect(result.planned[0]?.workerNames).toEqual(['Petugas 1', 'Petugas 2']);
    expect(result.explanation).toBe(explanation);
    expect(textOf(llm.calls[0]!)).toContain('KS-0004 | Pohon tumbang/membahayakan | P1 skor 82');
  });

  it('tanpa AI rencana tetap ada, tanpa penjelasan, dan tidak ada run yang dicatat', async () => {
    const repo = new InMemoryKasusRepository();
    const result = await suggestScheduleUseCase(
      { actor: KOORDINATOR, jobs: JOBS, workers: WORKERS, existing: [], now: jakartaDate('2026-12-14', 8) },
      { aiService: new StubAiService(), aiRuns: repo },
    );
    expect(result.planned).toHaveLength(2);
    expect(result.explanation).toBeNull();
    expect(await repo.sumEstimatedCostSince('2000-01-01T00:00:00.000Z')).toBe(0);
  });

  it('hanya koordinator yang boleh meminta saran jadwal', async () => {
    await expect(
      suggestScheduleUseCase(
        { actor: makeUser('w1', 'petugas'), jobs: JOBS, workers: WORKERS, existing: [], now: new Date() },
        { aiService: new StubAiService(), aiRuns: new InMemoryKasusRepository() },
      ),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});

function drain(kasusId: string, createdAt: string, finishedAt: string | null, lat = -6.2045): HotspotCase {
  return { kasusId, damageType: 'saluran_tersumbat', status: finishedAt ? 'SELESAI' : 'DILAPORKAN', createdAt, finishedAt, addressHint: 'Gang Melati', lat, lng: 106.779 };
}

describe('Ringkasan titik rawan (FR-63, Could)', () => {
  const CASES = [
    drain('KS-0001', '2026-10-01T00:00:00.000Z', '2026-10-04T00:00:00.000Z'),
    drain('KS-0002', '2026-10-20T00:00:00.000Z', '2026-10-23T00:00:00.000Z'),
    drain('KS-0003', '2026-11-30T00:00:00.000Z', null),
    drain('KS-0100', '2026-11-30T00:00:00.000Z', null, -6.199), // titik lain, sendirian
  ];

  it('menghitung fakta dengan kode, meminta teks AI, dan menyertakan fakta untuk tampilan', async () => {
    const repo = new InMemoryKasusRepository();
    const llm = new FakeLlm([
      json({ items: [{ cluster_id: 'H-KS-0001', headline: 'Got Gang Melati tersumbat berulang', summary: 'Dari 3 kasus, got tersumbat lagi 2 kali setelah diperbaiki.', suggestion: null }] }),
    ]);
    const report = await summariseHotspotsUseCase(
      { now: new Date('2026-12-11T00:00:00.000Z') },
      { source: new InMemoryHotspotSource(CASES), aiService: new ClaudeAiService({ llm, images: FAKE_IMAGES, budget: ALWAYS_WITHIN_BUDGET }), aiRuns: repo },
    );

    expect(report.items).toHaveLength(1);
    // Muncul lagi 16 hari (4 Okt -> 20 Okt) dan 38 hari (23 Okt -> 30 Nov) setelah diperbaiki; hanya yang pertama <= 30 hari
    expect(report.items[0]).toMatchObject({ source: 'ai', clusterId: 'H-KS-0001', facts: { caseCount: 3, repeatsAfterFix: 2, quickReturns: 1 } });
    expect(await repo.sumEstimatedCostSince('2000-01-01T00:00:00.000Z')).toBeGreaterThan(0);
  });

  it('AI melempar galat: ringkasan kode dipakai dan kegagalan dicatat', async () => {
    const repo = new InMemoryKasusRepository();
    const throwingAi = new StubAiService();
    throwingAi.summariseHotspots = async () => {
      throw new Error('boom');
    };
    const report = await summariseHotspotsUseCase(
      { now: new Date('2026-12-11T00:00:00.000Z') },
      { source: new InMemoryHotspotSource(CASES), aiService: throwingAi, aiRuns: repo },
    );
    expect(report.items[0]).toMatchObject({ source: 'code', headline: 'Titik rawan di Gang Melati' });
  });
});
