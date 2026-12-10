import {
  AI_CONFIG,
  DAMAGE_TYPE_BASELINE_DANGER,
  DAMAGE_TYPE_LABELS,
  DUPLICATE_FALLBACK_RADIUS_METERS,
  URGENCY_AGE_CAP_DAYS,
  URGENCY_REPORTER_CAP,
  URGENCY_THRESHOLDS,
  URGENCY_WEIGHTS,
} from '@/config/constants';
import type { DamageType, PriorityLabel, SeverityLevel } from '@/domain/types';
import type {
  AiService,
  CheckDuplicateInput,
  CheckDuplicateResult,
  ScoreUrgencyInput,
  ScoreUrgencyResult,
} from './contracts';

export function priorityLabelFromScore(score: number): PriorityLabel {
  if (score >= URGENCY_THRESHOLDS.P1) return 'P1';
  if (score >= URGENCY_THRESHOLDS.P2) return 'P2';
  if (score >= URGENCY_THRESHOLDS.P3) return 'P3';
  return 'P4';
}

function estimateSeverityFromDamageType(damageType: DamageType): SeverityLevel {
  const danger = DAMAGE_TYPE_BASELINE_DANGER[damageType];
  if (danger >= 80) return 3;
  if (danger >= 60) return 2;
  return 1;
}

export function computeBaselineUrgency(
  input: ScoreUrgencyInput,
  nowMs: number = Date.now(),
): ScoreUrgencyResult {
  const estimatedSeverity = input.severity ?? estimateSeverityFromDamageType(input.damageType);
  const severityNorm = (estimatedSeverity / 4) * 100;
  const dangerNorm = DAMAGE_TYPE_BASELINE_DANGER[input.damageType];
  const reportersNorm =
    (Math.min(Math.max(input.distinctReporters, 1), URGENCY_REPORTER_CAP) /
      URGENCY_REPORTER_CAP) *
    100;

  const createdMs = Date.parse(input.createdAt);
  const ageDays = Number.isFinite(createdMs)
    ? Math.max(0, (nowMs - createdMs) / (24 * 60 * 60 * 1000))
    : 0;
  const ageNorm = (Math.min(ageDays, URGENCY_AGE_CAP_DAYS) / URGENCY_AGE_CAP_DAYS) * 100;

  const rawScore =
    URGENCY_WEIGHTS.severity * severityNorm +
    URGENCY_WEIGHTS.danger * dangerNorm +
    URGENCY_WEIGHTS.reporters * reportersNorm +
    URGENCY_WEIGHTS.age * ageNorm;

  const score = Math.max(0, Math.min(100, Math.round(rawScore)));
  const label = priorityLabelFromScore(score);
  const typeLabel = DAMAGE_TYPE_LABELS[input.damageType];
  const reason = `Baseline ${typeLabel}, keparahan ${estimatedSeverity}/4, ${input.distinctReporters} pelapor`.slice(
    0,
    AI_CONFIG.reasonMaxChars,
  );

  return {
    score,
    label,
    reason,
    source: 'baseline',
    dangerScore: dangerNorm,
    estimatedSeverity,
    model: 'baseline-fallback',
    latencyMs: 0,
    inputTokens: 0,
    outputTokens: 0,
    estimatedCostUsd: 0,
    usedFallback: true,
  };
}

// shortcut: stub/fallback deterministik berbasis rumus PRD sebelum ClaudeAiService Vincent terhubung
export class StubAiService implements AiService {
  async scoreUrgency(input: ScoreUrgencyInput): Promise<ScoreUrgencyResult> {
    const start = Date.now();
    const result = computeBaselineUrgency(input);
    return {
      ...result,
      latencyMs: Date.now() - start,
    };
  }

  async checkDuplicate(input: CheckDuplicateInput): Promise<CheckDuplicateResult> {
    const start = Date.now();
    const closestSameType = input.candidates.find(
      (candidate) =>
        candidate.damageType === input.damageType &&
        candidate.distanceMeters <= DUPLICATE_FALLBACK_RADIUS_METERS,
    );

    if (closestSameType) {
      return {
        verdict: 'possible',
        kasusId: closestSameType.kasusId,
        confidence: 0.6,
        reason: `Fallback jarak ${Math.round(closestSameType.distanceMeters)} m dengan tipe sama; perlu konfirmasi koordinator`,
        model: 'baseline-fallback',
        latencyMs: Date.now() - start,
        inputTokens: 0,
        outputTokens: 0,
        estimatedCostUsd: 0,
        usedFallback: true,
      };
    }

    return {
      verdict: 'new',
      kasusId: null,
      confidence: 0,
      reason: 'Tidak ada kandidat duplikat dekat pada mode baseline',
      model: 'baseline-fallback',
      latencyMs: Date.now() - start,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
      usedFallback: true,
    };
  }
}
