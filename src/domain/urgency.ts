import {
  DAMAGE_TYPE_BASELINE_DANGER,
  URGENCY_AGE_CAP_DAYS,
  URGENCY_REPORTER_CAP,
  URGENCY_THRESHOLDS,
  URGENCY_WEIGHTS,
} from '@/config/constants';
import type { DamageType, PriorityLabel, SeverityLevel } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Rentang skor tiap label (FR-60): P1 >= 75, P2 50-74, P3 25-49, P4 < 25. */
export const PRIORITY_LABEL_RANGES: Readonly<Record<PriorityLabel, { min: number; max: number }>> = {
  P1: { min: URGENCY_THRESHOLDS.P1, max: 100 },
  P2: { min: URGENCY_THRESHOLDS.P2, max: URGENCY_THRESHOLDS.P1 - 1 },
  P3: { min: URGENCY_THRESHOLDS.P3, max: URGENCY_THRESHOLDS.P2 - 1 },
  P4: { min: 0, max: URGENCY_THRESHOLDS.P3 - 1 },
};

export interface UrgencyParts {
  /** Rating petugas 1-4 setelah verifikasi; sebelum itu tebakan AI atau baseline. */
  severity: SeverityLevel;
  /** Bagian bahaya 0-100: dari AI, atau bobot per jenis kerusakan sebagai fallback. */
  danger: number;
  distinctReporters: number;
  ageDays: number;
}

export interface UrgencyScore {
  score: number;
  label: PriorityLabel;
  normalized: { severity: number; danger: number; reporters: number; age: number };
}

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function priorityLabelFromScore(score: number): PriorityLabel {
  if (score >= URGENCY_THRESHOLDS.P1) return 'P1';
  if (score >= URGENCY_THRESHOLDS.P2) return 'P2';
  if (score >= URGENCY_THRESHOLDS.P3) return 'P3';
  return 'P4';
}

export function ageInDays(createdAtIso: string, nowMs: number): number {
  const createdMs = Date.parse(createdAtIso);
  if (!Number.isFinite(createdMs)) return 0;
  return Math.max(0, (nowMs - createdMs) / DAY_MS);
}

/**
 * Rumus FR-60: skor = 0.40 x keparahan + 0.25 x bahaya + 0.20 x pelapor + 0.15 x umur, tiap bagian 0-100.
 * Bagian pelapor dibatasi URGENCY_REPORTER_CAP agar area ramai tidak selalu mengalahkan kerusakan berbahaya.
 */
export function computeUrgencyScore(parts: UrgencyParts): UrgencyScore {
  const severity = (parts.severity / 4) * 100;
  const danger = clampScore(parts.danger);
  const reporters =
    (Math.min(Math.max(parts.distinctReporters, 1), URGENCY_REPORTER_CAP) / URGENCY_REPORTER_CAP) * 100;
  const age = (Math.min(Math.max(parts.ageDays, 0), URGENCY_AGE_CAP_DAYS) / URGENCY_AGE_CAP_DAYS) * 100;

  const score = clampScore(
    URGENCY_WEIGHTS.severity * severity +
      URGENCY_WEIGHTS.danger * danger +
      URGENCY_WEIGHTS.reporters * reporters +
      URGENCY_WEIGHTS.age * age,
  );

  return { score, label: priorityLabelFromScore(score), normalized: { severity, danger, reporters, age } };
}

export function baselineDanger(damageType: DamageType): number {
  return DAMAGE_TYPE_BASELINE_DANGER[damageType];
}

/** Tebakan keparahan tanpa AI dan sebelum petugas menilai, dari bobot bahaya per jenis. */
export function baselineSeverity(damageType: DamageType): SeverityLevel {
  const danger = baselineDanger(damageType);
  if (danger >= 80) return 3;
  if (danger >= 60) return 2;
  return 1;
}

/**
 * Skor untuk label yang dipilih koordinator (FR-44): skor sekarang dijepit ke rentang label itu,
 * sehingga urutan antar-kasus dalam satu label tetap masuk akal.
 */
export function scoreForManualLabel(currentScore: number, label: PriorityLabel): number {
  const range = PRIORITY_LABEL_RANGES[label];
  return Math.max(range.min, Math.min(range.max, clampScore(currentScore)));
}
