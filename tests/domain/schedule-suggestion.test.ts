import { describe, expect, it } from 'vitest';
import { formatWibSlot, jakartaDate, jakartaParts, validateSlot, type Slot } from '@/domain/schedule';
import { orderJobs, suggestSchedule, type PlanningJob } from '@/domain/schedule-suggestion';

const MONDAY = '2026-12-14';
const WORKERS = ['w1', 'w2'];

function job(kasusId: string, priorityScore: number, durationHours: number, crewSize: 1 | 2 = 1): PlanningJob {
  return { kasusId, priorityScore, priorityLabel: priorityScore >= 75 ? 'P1' : 'P2', durationHours, crewSize };
}

function toSlots(planned: ReturnType<typeof suggestSchedule>['planned']): Slot[] {
  return planned.flatMap((p) => p.workerIds.map((workerId) => ({ kasusId: p.kasusId, workerId, start: p.start, end: p.end })));
}

describe('Saran jadwal greedy FR-64', () => {
  it('mengurutkan prioritas tertinggi dulu, lalu durasi terpendek', () => {
    const ordered = orderJobs([job('KS-0003', 60, 2), job('KS-0001', 90, 3), job('KS-0002', 90, 1)]);
    expect(ordered.map((j) => j.kasusId)).toEqual(['KS-0002', 'KS-0001', 'KS-0003']);
  });

  it('menaruh setiap kasus di slot kosong paling awal, membagi beban, dan menunggu kedua petugas untuk pekerjaan 2 orang', () => {
    const result = suggestSchedule({
      jobs: [job('KS-0003', 60, 2, 2), job('KS-0001', 90, 3), job('KS-0002', 90, 1)],
      workerIds: WORKERS,
      existing: [],
      from: jakartaDate(MONDAY, 7),
    });

    expect(result.unplaced).toEqual([]);
    const byId = new Map(result.planned.map((p) => [p.kasusId, p]));
    expect(byId.get('KS-0002')).toMatchObject({ workerIds: ['w1'], start: jakartaDate(MONDAY, 8), end: jakartaDate(MONDAY, 9) });
    expect(byId.get('KS-0001')).toMatchObject({ workerIds: ['w2'], start: jakartaDate(MONDAY, 8), end: jakartaDate(MONDAY, 11) });
    // Pekerjaan 2 orang baru bisa saat w2 selesai pukul 11.00
    expect(byId.get('KS-0003')).toMatchObject({ start: jakartaDate(MONDAY, 11), end: jakartaDate(MONDAY, 13) });
    expect(byId.get('KS-0003')?.workerIds.sort()).toEqual(['w1', 'w2']);
  });

  it('setiap slot hasil saran lolos semua aturan FR-43 terhadap jadwal yang sudah ada dan slot lain', () => {
    const existing: Slot[] = [{ kasusId: 'KS-0100', workerId: 'w1', start: jakartaDate(MONDAY, 8), end: jakartaDate(MONDAY, 12) }];
    const jobs = Array.from({ length: 8 }, (_, i) => job(`KS-00${10 + i}`, 50 + i * 5, 1 + (i % 4), i % 3 === 0 ? 2 : 1));
    const result = suggestSchedule({ jobs, workerIds: WORKERS, existing, from: jakartaDate(MONDAY, 8) });

    expect(result.planned).toHaveLength(8);
    const all = [...existing, ...toSlots(result.planned)];
    for (const p of result.planned) {
      const check = validateSlot({
        start: p.start,
        durationHours: (p.end.getTime() - p.start.getTime()) / 3_600_000,
        crewSize: p.workerIds.length as 1 | 2,
        workerIds: p.workerIds,
        existing: all,
        ignoreKasusId: p.kasusId,
      });
      expect(check.ok).toBe(true);
    }
  });

  it('melompati hari Minggu dan jam setelah 17.00 ke jam kerja berikutnya', () => {
    const sundayResult = suggestSchedule({ jobs: [job('KS-0001', 80, 2)], workerIds: WORKERS, existing: [], from: jakartaDate('2026-12-13', 9) });
    expect(sundayResult.planned[0]?.start).toEqual(jakartaDate(MONDAY, 8));

    const eveningResult = suggestSchedule({ jobs: [job('KS-0001', 80, 2)], workerIds: WORKERS, existing: [], from: jakartaDate(MONDAY, 16) });
    expect(jakartaParts(eveningResult.planned[0]!.start).dateKey).toBe('2026-12-15');
    expect(jakartaParts(eveningResult.planned[0]!.start).hour).toBe(8);
  });

  it('menjelaskan kasus yang tidak bisa dijadwalkan', () => {
    const result = suggestSchedule({
      jobs: [job('KS-0001', 80, 10), job('KS-0002', 70, 0), job('KS-0003', 60, 2, 2)],
      workerIds: ['w1'],
      existing: [],
      from: jakartaDate(MONDAY, 8),
    });
    expect(result.planned).toEqual([]);
    expect(result.unplaced.map((u) => u.kasusId)).toEqual(['KS-0001', 'KS-0002', 'KS-0003']);
    expect(result.unplaced[0]?.reason).toContain('melebihi satu hari kerja');
    expect(result.unplaced[2]?.reason).toContain('Butuh 2 petugas');
  });

  it('melaporkan bila tidak ada slot dalam rentang hari yang dicari', () => {
    const result = suggestSchedule({ jobs: [job('KS-0001', 80, 9)], workerIds: ['w1'], existing: [], from: jakartaDate(MONDAY, 9), horizonDays: 0.2 });
    expect(result.unplaced[0]?.reason).toContain('Tidak ada slot kosong');
  });

  it('memformat label slot WIB untuk manusia', () => {
    expect(formatWibSlot(jakartaDate(MONDAY, 8), jakartaDate(MONDAY, 10.5))).toBe('Senin 14/12 08.00-10.30 WIB');
  });
});
