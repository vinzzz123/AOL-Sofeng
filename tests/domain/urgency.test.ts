import { describe, expect, it } from 'vitest';
import {
  PRIORITY_LABEL_RANGES,
  ageInDays,
  baselineSeverity,
  computeUrgencyScore,
  priorityLabelFromScore,
  scoreForManualLabel,
} from '@/domain/urgency';
import { computeBaselineUrgency } from '@/infrastructure/ai/stub-ai-service';

describe('Rumus urgensi FR-60', () => {
  it('menghitung 0.40 keparahan + 0.25 bahaya + 0.20 pelapor + 0.15 umur pada skala 0-100', () => {
    // keparahan 4/4 = 100, bahaya 80, pelapor 5/5 = 100, umur 7/14 hari = 50
    const result = computeUrgencyScore({ severity: 4, danger: 80, distinctReporters: 5, ageDays: 7 });
    expect(result.score).toBe(Math.round(0.4 * 100 + 0.25 * 80 + 0.2 * 100 + 0.15 * 50));
    expect(result.label).toBe('P1');
  });

  it('memakai batas P1-P4 yang tepat: 75, 50, 25', () => {
    expect(priorityLabelFromScore(100)).toBe('P1');
    expect(priorityLabelFromScore(75)).toBe('P1');
    expect(priorityLabelFromScore(74)).toBe('P2');
    expect(priorityLabelFromScore(50)).toBe('P2');
    expect(priorityLabelFromScore(49)).toBe('P3');
    expect(priorityLabelFromScore(25)).toBe('P3');
    expect(priorityLabelFromScore(24)).toBe('P4');
    expect(priorityLabelFromScore(0)).toBe('P4');
  });

  it('membatasi bagian pelapor sehingga area ramai tidak mengalahkan kerusakan berbahaya', () => {
    const fiveReporters = computeUrgencyScore({ severity: 1, danger: 10, distinctReporters: 5, ageDays: 0 });
    const fiftyReporters = computeUrgencyScore({ severity: 1, danger: 10, distinctReporters: 50, ageDays: 0 });
    expect(fiftyReporters.score).toBe(fiveReporters.score);

    const dangerousSingle = computeUrgencyScore({ severity: 4, danger: 95, distinctReporters: 1, ageDays: 0 });
    const busyHarmless = computeUrgencyScore({ severity: 1, danger: 10, distinctReporters: 50, ageDays: 0 });
    expect(dangerousSingle.score).toBeGreaterThan(busyHarmless.score);
  });

  it('menaikkan skor perlahan sesuai umur sampai batas 14 hari', () => {
    const base = { severity: 2 as const, danger: 50, distinctReporters: 1 };
    const fresh = computeUrgencyScore({ ...base, ageDays: 0 }).score;
    const week = computeUrgencyScore({ ...base, ageDays: 7 }).score;
    const capped = computeUrgencyScore({ ...base, ageDays: 14 }).score;
    const old = computeUrgencyScore({ ...base, ageDays: 60 }).score;
    expect(week).toBeGreaterThan(fresh);
    expect(capped).toBeGreaterThan(week);
    expect(old).toBe(capped);
  });

  it('menjepit bahaya di luar 0-100 dan menangani tanggal yang tidak valid', () => {
    expect(computeUrgencyScore({ severity: 1, danger: 500, distinctReporters: 1, ageDays: 0 }).normalized.danger).toBe(100);
    expect(computeUrgencyScore({ severity: 1, danger: -20, distinctReporters: 1, ageDays: 0 }).normalized.danger).toBe(0);
    expect(ageInDays('bukan-tanggal', Date.now())).toBe(0);
    expect(ageInDays('2026-12-01T00:00:00.000Z', Date.parse('2026-12-03T00:00:00.000Z'))).toBe(2);
  });

  it('skor manual koordinator dijepit ke rentang label yang dipilih (FR-44)', () => {
    expect(scoreForManualLabel(40, 'P1')).toBe(PRIORITY_LABEL_RANGES.P1.min);
    expect(scoreForManualLabel(90, 'P3')).toBe(PRIORITY_LABEL_RANGES.P3.max);
    expect(scoreForManualLabel(60, 'P2')).toBe(60);
    for (const label of ['P1', 'P2', 'P3', 'P4'] as const) {
      expect(priorityLabelFromScore(scoreForManualLabel(55, label))).toBe(label);
    }
  });

  it('baseline tanpa AI memakai bobot bahaya per jenis dan tebakan keparahan, dengan alasan yang hanya berisi angka input', () => {
    const now = Date.parse('2026-12-11T00:00:00.000Z');
    const result = computeBaselineUrgency(
      {
        kasusId: 'KS-0001',
        damageType: 'pohon_tumbang',
        description: 'Pohon miring ke jalan',
        severity: null,
        distinctReporters: 2,
        createdAt: '2026-12-08T00:00:00.000Z',
      },
      now,
    );
    expect(baselineSeverity('pohon_tumbang')).toBe(3);
    expect(result.estimatedSeverity).toBe(3);
    expect(result.dangerScore).toBe(85);
    expect(result.source).toBe('baseline');
    expect(result.usedFallback).toBe(true);
    expect(result.reason).toContain('2 pelapor');
    expect(result.reason).toContain('menunggu 3 hari');
  });
});
