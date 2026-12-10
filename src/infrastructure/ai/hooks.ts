import {
  AI_CONFIG,
  DUPLICATE_RADIUS_METERS,
  SIMILAR_DAMAGE_GROUPS,
} from '@/config/constants';
import type { AiRunRepository, KasusRepository } from '@/infrastructure/repositories/contracts';
import type { AiService } from './contracts';
import { StubAiService, computeBaselineUrgency } from './stub-ai-service';

export interface AiHookDeps {
  repo: KasusRepository;
  aiRuns: AiRunRepository;
  aiService?: AiService;
}

function getErrorCode(err: unknown): string {
  if (err instanceof Error) {
    return err.name || 'AI_ERROR';
  }
  return 'AI_UNKNOWN_ERROR';
}

async function safeLogAiRun(
  aiRuns: AiRunRepository,
  payload: Parameters<AiRunRepository['logAiRun']>[0],
): Promise<void> {
  try {
    await aiRuns.logAiRun(payload);
  } catch {
    // NFR-07: kegagalan mencatat log AI tidak boleh menggagalkan penyimpanan kasus
  }
}

async function scoreAndApplyUrgency(
  kasusId: string,
  deps: AiHookDeps,
  laporanId?: string,
): Promise<void> {
  const kasus = await deps.repo.getKasusById(kasusId);
  if (!kasus) {
    return;
  }

  // FR-65: skor prioritas manual dari koordinator tidak pernah ditimpa oleh AI/baseline
  if (kasus.priorityLockedManual) {
    return;
  }

  const laporanList = await deps.repo.listLaporanByKasusId(kasusId);
  const buktiList = await deps.repo.listBuktiByKasusId(kasusId, false);
  const description = laporanList.map((item) => item.description).join(' | ') || kasus.damageType;
  const evidencePaths = buktiList.map((item) => item.storagePath);

  const aiService = deps.aiService ?? new StubAiService();
  const input = {
    kasusId: kasus.id,
    damageType: kasus.damageType,
    description,
    severity: kasus.severity,
    distinctReporters: kasus.distinctReporters,
    createdAt: kasus.createdAt,
    evidencePaths,
  };

  let result;
  const startedAt = Date.now();
  try {
    result = await aiService.scoreUrgency(input);
    await safeLogAiRun(deps.aiRuns, {
      feature: 'urgency',
      kasusId: kasus.id,
      laporanId: laporanId ?? null,
      model: result.model,
      latencyMs: result.latencyMs,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      estimatedCostUsd: result.estimatedCostUsd,
      valid: true,
      usedFallback: result.usedFallback,
    });
  } catch (err) {
    result = computeBaselineUrgency(input);
    await safeLogAiRun(deps.aiRuns, {
      feature: 'urgency',
      kasusId: kasus.id,
      laporanId: laporanId ?? null,
      model: AI_CONFIG.defaultModel,
      latencyMs: Date.now() - startedAt,
      valid: false,
      usedFallback: true,
      errorCode: getErrorCode(err),
    });
  }

  await deps.repo.setPriority(
    kasus.id,
    result.score,
    result.label,
    result.reason,
    result.source,
  );
}

export async function triggerAiAfterReportSaved(params: {
  laporanId: string;
  kasusId: string;
  deps: AiHookDeps;
}): Promise<{ finalKasusId: string }> {
  const { laporanId, kasusId, deps } = params;
  const laporan = await deps.repo.getLaporanById(laporanId);
  const kasus = await deps.repo.getKasusById(kasusId);
  if (!laporan || !kasus) {
    return { finalKasusId: kasusId };
  }

  const aiService = deps.aiService ?? new StubAiService();
  const similarTypes = SIMILAR_DAMAGE_GROUPS[laporan.damageType];
  const rawCandidates = await deps.repo.findActiveKasusNear(
    laporan.lat,
    laporan.lng,
    DUPLICATE_RADIUS_METERS,
    similarTypes,
    AI_CONFIG.maxCandidates + 1,
  );
  const candidates = rawCandidates
    .filter((candidate) => candidate.kasusId !== kasusId)
    .slice(0, AI_CONFIG.maxCandidates);

  let finalKasusId = kasusId;

  if (candidates.length > 0) {
    const buktiList = await deps.repo.listBuktiByKasusId(kasusId, false);
    const dupInput = {
      laporanId,
      damageType: laporan.damageType,
      description: laporan.description,
      lat: laporan.lat,
      lng: laporan.lng,
      evidencePaths: buktiList.map((b) => b.storagePath),
      candidates,
    };

    const startedAt = Date.now();
    let dupResult;
    try {
      dupResult = await aiService.checkDuplicate(dupInput);
      await safeLogAiRun(deps.aiRuns, {
        feature: 'duplicate',
        kasusId,
        laporanId,
        model: dupResult.model,
        latencyMs: dupResult.latencyMs,
        inputTokens: dupResult.inputTokens,
        outputTokens: dupResult.outputTokens,
        estimatedCostUsd: dupResult.estimatedCostUsd,
        valid: true,
        usedFallback: dupResult.usedFallback,
      });
    } catch (err) {
      // NFR-07: fallback tanpa auto-merge jika layanan AI gagal
      dupResult = await new StubAiService().checkDuplicate(dupInput);
      await safeLogAiRun(deps.aiRuns, {
        feature: 'duplicate',
        kasusId,
        laporanId,
        model: AI_CONFIG.defaultModel,
        latencyMs: Date.now() - startedAt,
        valid: false,
        usedFallback: true,
        errorCode: getErrorCode(err),
      });
    }

    const candidateIds = new Set(candidates.map((c) => c.kasusId));
    const targetKasusId =
      dupResult.kasusId && candidateIds.has(dupResult.kasusId) ? dupResult.kasusId : null;

    if (dupResult.verdict === 'merge' && targetKasusId) {
      try {
        finalKasusId = await deps.repo.linkLaporan(laporanId, targetKasusId, {
          similarityScore: dupResult.confidence,
          reason: dupResult.reason,
        });
      } catch {
        // Kandidat kemungkinan baru saja ditutup sebelum merge; lanjutkan dengan kasus baru
        finalKasusId = kasusId;
      }
    } else if (dupResult.verdict === 'possible' && targetKasusId) {
      await deps.repo.markPossibleDuplicate(kasusId, targetKasusId);
    }
  }

  await scoreAndApplyUrgency(finalKasusId, deps, laporanId);
  return { finalKasusId };
}

export async function triggerAiAfterVerified(params: {
  kasusId: string;
  deps: AiHookDeps;
}): Promise<void> {
  await scoreAndApplyUrgency(params.kasusId, params.deps);
}

export async function triggerAiAfterReporterAdded(params: {
  kasusId: string;
  deps: AiHookDeps;
}): Promise<void> {
  await scoreAndApplyUrgency(params.kasusId, params.deps);
}
