import {
  AI_CONFIG,
  DAMAGE_TYPE_LABELS,
  DUPLICATE_CONFIDENCE_SCORES,
  DUPLICATE_FALLBACK_RADIUS_METERS,
} from '@/config/constants';
import { plainHotspotSummary } from '@/domain/hotspot';
import {
  ageInDays,
  baselineDanger,
  baselineSeverity,
  computeUrgencyScore,
  priorityLabelFromScore,
} from '@/domain/urgency';
import type {
  AiCallMeta,
  AiService,
  CheckDuplicateInput,
  CheckDuplicateResult,
  ExplainScheduleResult,
  ScoreUrgencyInput,
  ScoreUrgencyResult,
  SummariseHotspotsInput,
  SummariseHotspotsResult,
} from './contracts';

export { priorityLabelFromScore };

export const BASELINE_MODEL = 'baseline-fallback';

function codeMeta(errorCode: string | null = null, valid = true): AiCallMeta {
  return {
    model: BASELINE_MODEL,
    latencyMs: 0,
    inputTokens: 0,
    outputTokens: 0,
    estimatedCostUsd: 0,
    usedFallback: true,
    valid,
    errorCode,
  };
}

/** Alasan prioritas dari kode; hanya memuat angka yang memang dari input (lolos pemeriksaan angka). */
export function baselineUrgencyReason(input: {
  damageType: ScoreUrgencyInput['damageType'];
  severity: number;
  distinctReporters: number;
  ageDays: number;
}): string {
  const days = Math.floor(input.ageDays);
  const ageText = days >= 1 ? `, menunggu ${days} hari` : '';
  return `${DAMAGE_TYPE_LABELS[input.damageType]}, keparahan ${input.severity}/4, ${input.distinctReporters} pelapor${ageText}`.slice(
    0,
    AI_CONFIG.reasonMaxChars,
  );
}

/** Skor urgensi tanpa AI (NFR-07): bagian bahaya memakai bobot per jenis kerusakan. */
export function computeBaselineUrgency(
  input: ScoreUrgencyInput,
  nowMs: number = Date.now(),
): ScoreUrgencyResult {
  const estimatedSeverity = input.severity ?? baselineSeverity(input.damageType);
  const dangerScore = baselineDanger(input.damageType);
  const ageDays = ageInDays(input.createdAt, nowMs);
  const { score, label } = computeUrgencyScore({
    severity: estimatedSeverity,
    danger: dangerScore,
    distinctReporters: input.distinctReporters,
    ageDays,
  });

  return {
    score,
    label,
    reason: baselineUrgencyReason({
      damageType: input.damageType,
      severity: estimatedSeverity,
      distinctReporters: input.distinctReporters,
      ageDays,
    }),
    source: 'baseline',
    dangerScore,
    estimatedSeverity,
    ...codeMeta(),
  };
}

/** Fallback duplikat (FR-61): tanpa tautan otomatis; jenis sama dalam 30 m ditandai untuk koordinator. */
export function computeBaselineDuplicate(input: CheckDuplicateInput): CheckDuplicateResult {
  const closestSameType = input.candidates.find(
    (candidate) =>
      candidate.damageType === input.damageType &&
      candidate.distanceMeters <= DUPLICATE_FALLBACK_RADIUS_METERS,
  );

  if (closestSameType) {
    return {
      verdict: 'possible',
      kasusId: closestSameType.kasusId,
      confidence: DUPLICATE_CONFIDENCE_SCORES.medium,
      reason: `Fallback jarak ${Math.round(closestSameType.distanceMeters)} m dengan jenis sama; perlu konfirmasi koordinator`,
      aiAnswer: null,
      ...codeMeta(),
    };
  }

  return {
    verdict: 'new',
    kasusId: null,
    confidence: 0,
    reason: 'Tidak ada kandidat duplikat dekat pada mode baseline',
    aiAnswer: null,
    ...codeMeta(),
  };
}

/** AiService tanpa panggilan model: dipakai bila kunci API tidak ada, dan sebagai fallback ClaudeAiService. */
export class StubAiService implements AiService {
  async scoreUrgency(input: ScoreUrgencyInput): Promise<ScoreUrgencyResult> {
    return computeBaselineUrgency(input);
  }

  async checkDuplicate(input: CheckDuplicateInput): Promise<CheckDuplicateResult> {
    return computeBaselineDuplicate(input);
  }

  // Tanpa AI tidak ada penjelasan; rencana tetap tampil (fallback FR-64)
  async explainSchedule(): Promise<ExplainScheduleResult> {
    return { text: null, ...codeMeta() };
  }

  async summariseHotspots(input: SummariseHotspotsInput): Promise<SummariseHotspotsResult> {
    return {
      items: input.hotspots.map((facts) => ({
        clusterId: facts.clusterId,
        ...plainHotspotSummary(facts),
        suggestion: null,
        source: 'code' as const,
      })),
      ...codeMeta(),
    };
  }
}
