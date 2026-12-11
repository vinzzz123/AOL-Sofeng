import { DAMAGE_TYPE_LABELS } from '@/config/constants';
import { formatWibSlot, type Slot } from '@/domain/schedule';
import { suggestSchedule, type PlanningJob } from '@/domain/schedule-suggestion';
import type { DamageType, User } from '@/domain/types';
import type { AiCallMeta, AiService } from '@/infrastructure/ai/contracts';
import { llmErrorCode } from '@/infrastructure/ai/llm-client';
import { BASELINE_MODEL } from '@/infrastructure/ai/stub-ai-service';
import type { AiRunRepository } from '@/infrastructure/repositories/contracts';
import { requireRole } from './auth';

/**
 * Saran jadwal (FR-64, Could). Algoritma greedy di domain menyusun rencana; AI hanya menjelaskan urutannya.
 * Tidak ada yang tersimpan: koordinator menyetujui lewat alur penjadwalan biasa (FR-43), dengan from_ai_suggestion = true.
 */

export interface SuggestScheduleRequest {
  actor: User;
  jobs: Array<PlanningJob & { damageType: DamageType }>;
  workers: Array<{ id: string; name: string }>;
  existing: Slot[];
  now: Date;
}

export interface SuggestedSlot {
  kasusId: string;
  workerIds: string[];
  workerNames: string[];
  start: string;
  end: string;
  slotLabel: string;
}

export interface SuggestScheduleResponse {
  planned: SuggestedSlot[];
  unplaced: Array<{ kasusId: string; reason: string }>;
  /** Penjelasan AI, ditandai sebagai saran di layar; null bila AI tidak tersedia atau teksnya tidak lolos. */
  explanation: string | null;
}

export interface SuggestScheduleDeps {
  aiService: AiService;
  aiRuns: AiRunRepository;
}

async function safeLog(aiRuns: AiRunRepository, meta: AiCallMeta): Promise<void> {
  // Panggilan yang tidak memakai model sama sekali (stub tanpa galat) tidak perlu dicatat
  if (meta.model === BASELINE_MODEL && meta.errorCode === null) return;
  try {
    await aiRuns.logAiRun({ feature: 'schedule', ...meta });
  } catch {
    // NFR-07: kegagalan log tidak menggagalkan saran jadwal
  }
}

export async function suggestScheduleUseCase(
  request: SuggestScheduleRequest,
  deps: SuggestScheduleDeps,
): Promise<SuggestScheduleResponse> {
  requireRole(request.actor, ['koordinator']);

  const nameOf = new Map(request.workers.map((w) => [w.id, w.name]));
  const jobsById = new Map(request.jobs.map((j) => [j.kasusId, j]));
  const suggestion = suggestSchedule({
    jobs: request.jobs,
    workerIds: request.workers.map((w) => w.id),
    existing: request.existing,
    from: request.now,
  });

  const planned: SuggestedSlot[] = suggestion.planned.map((p) => ({
    kasusId: p.kasusId,
    workerIds: p.workerIds,
    workerNames: p.workerIds.map((id) => nameOf.get(id) ?? id),
    start: p.start.toISOString(),
    end: p.end.toISOString(),
    slotLabel: formatWibSlot(p.start, p.end),
  }));

  let explanation: string | null = null;
  try {
    const result = await deps.aiService.explainSchedule({
      planned: planned.map((p, i) => {
        const job = jobsById.get(p.kasusId)!;
        return {
          rank: i + 1,
          kasusId: p.kasusId,
          damageTypeLabel: DAMAGE_TYPE_LABELS[job.damageType],
          priorityLabel: job.priorityLabel,
          priorityScore: job.priorityScore,
          durationHours: job.durationHours,
          crewSize: job.crewSize,
          workerNames: p.workerNames,
          slotLabel: p.slotLabel,
        };
      }),
      unplaced: suggestion.unplaced,
    });
    explanation = result.text;
    await safeLog(deps.aiRuns, result);
  } catch (err) {
    // Rencana tetap tampil tanpa penjelasan (fallback FR-64)
    await safeLog(deps.aiRuns, {
      model: 'unknown',
      latencyMs: 0,
      inputTokens: 0,
      outputTokens: 0,
      estimatedCostUsd: 0,
      usedFallback: true,
      valid: false,
      errorCode: llmErrorCode(err),
    });
  }

  return { planned, unplaced: suggestion.unplaced, explanation };
}
