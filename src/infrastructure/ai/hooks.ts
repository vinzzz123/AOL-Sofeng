import { AI_CONFIG, DUPLICATE_RADIUS_METERS, SIMILAR_DAMAGE_GROUPS } from '@/config/constants';
import type { AiFeature, Bukti } from '@/domain/types';
import type { AiRunRepository, KasusRepository } from '@/infrastructure/repositories/contracts';
import type { AiCallMeta, AiService, CheckDuplicateResult, DuplicateCandidateContext } from './contracts';
import { llmErrorCode } from './llm-client';
import { StubAiService, computeBaselineDuplicate, computeBaselineUrgency } from './stub-ai-service';

export interface AiHookDeps {
  repo: KasusRepository;
  aiRuns: AiRunRepository;
  aiService?: AiService;
}

/** Hanya foto yang dikirim ke AI; video diwakili frame JPEG yang diunggah browser sebagai foto. */
function photoPaths(bukti: readonly Bukti[]): string[] {
  return bukti.filter((b) => b.mediaKind === 'photo').map((b) => b.storagePath);
}

async function safeLogAiRun(
  aiRuns: AiRunRepository,
  feature: AiFeature,
  ids: { kasusId: string | null; laporanId: string | null },
  meta: AiCallMeta,
): Promise<void> {
  try {
    await aiRuns.logAiRun({
      feature,
      kasusId: ids.kasusId,
      laporanId: ids.laporanId,
      model: meta.model,
      latencyMs: meta.latencyMs,
      inputTokens: meta.inputTokens,
      outputTokens: meta.outputTokens,
      estimatedCostUsd: meta.estimatedCostUsd,
      valid: meta.valid,
      usedFallback: meta.usedFallback,
      errorCode: meta.errorCode,
    });
  } catch {
    // NFR-07: kegagalan mencatat log AI tidak boleh menggagalkan penyimpanan kasus
  }
}

/** Galat tak terduga dari layanan AI: hasil kode, ditandai tidak valid, dengan kode galat untuk log. */
function unexpectedFailure(err: unknown, startedAt: number): Pick<AiCallMeta, 'valid' | 'usedFallback' | 'errorCode' | 'latencyMs' | 'model'> {
  return {
    model: AI_CONFIG.defaultModel,
    latencyMs: Date.now() - startedAt,
    valid: false,
    usedFallback: true,
    errorCode: llmErrorCode(err),
  };
}

async function scoreAndApplyUrgency(kasusId: string, deps: AiHookDeps, laporanId?: string): Promise<void> {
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
  const input = {
    kasusId: kasus.id,
    damageType: kasus.damageType,
    description: laporanList.map((item) => item.description).join(' | ') || kasus.damageType,
    severity: kasus.severity,
    distinctReporters: kasus.distinctReporters,
    createdAt: kasus.createdAt,
    evidencePaths: photoPaths(buktiList),
  };

  const aiService = deps.aiService ?? new StubAiService();
  const startedAt = Date.now();
  let result;
  try {
    result = await aiService.scoreUrgency(input);
  } catch (err) {
    result = { ...computeBaselineUrgency(input), ...unexpectedFailure(err, startedAt) };
  }
  await safeLogAiRun(deps.aiRuns, 'urgency', { kasusId: kasus.id, laporanId: laporanId ?? null }, result);

  await deps.repo.setPriority(kasus.id, result.score, result.label, result.reason, result.source);
}

async function buildCandidateContexts(
  deps: AiHookDeps,
  laporan: { lat: number; lng: number; damageType: keyof typeof SIMILAR_DAMAGE_GROUPS },
  excludeKasusId: string,
): Promise<DuplicateCandidateContext[]> {
  const raw = await deps.repo.findActiveKasusNear(
    laporan.lat,
    laporan.lng,
    DUPLICATE_RADIUS_METERS,
    SIMILAR_DAMAGE_GROUPS[laporan.damageType],
    AI_CONFIG.maxCandidates + 1,
  );
  const candidates = raw
    .filter((candidate) => candidate.kasusId !== excludeKasusId)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, AI_CONFIG.maxCandidates);

  return Promise.all(
    candidates.map(async (candidate) => {
      const [laporanList, buktiList] = await Promise.all([
        deps.repo.listLaporanByKasusId(candidate.kasusId),
        deps.repo.listBuktiByKasusId(candidate.kasusId, false),
      ]);
      return {
        ...candidate,
        description: laporanList[0]?.description ?? null,
        evidencePaths: photoPaths(buktiList).slice(0, AI_CONFIG.maxImagesPerCandidate),
      };
    }),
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

  const candidates = await buildCandidateContexts(deps, laporan, kasusId);
  let finalKasusId = kasusId;

  // Tanpa kandidat: kasus baru, tanpa panggilan AI (FR-61)
  if (candidates.length > 0) {
    const buktiList = await deps.repo.listBuktiByKasusId(kasusId, false);
    const dupInput = {
      laporanId,
      damageType: laporan.damageType,
      description: laporan.description,
      lat: laporan.lat,
      lng: laporan.lng,
      evidencePaths: photoPaths(buktiList),
      candidates,
    };

    const aiService = deps.aiService ?? new StubAiService();
    const startedAt = Date.now();
    let dupResult: CheckDuplicateResult;
    try {
      dupResult = await aiService.checkDuplicate(dupInput);
    } catch (err) {
      // NFR-07: fallback tanpa auto-merge jika layanan AI gagal
      dupResult = { ...computeBaselineDuplicate(dupInput), ...unexpectedFailure(err, startedAt) };
    }
    await safeLogAiRun(deps.aiRuns, 'duplicate', { kasusId, laporanId }, dupResult);

    // Lapis kedua: ID target harus salah satu kandidat, apa pun yang dikembalikan layanan
    const candidateIds = new Set(candidates.map((c) => c.kasusId));
    const targetKasusId = dupResult.kasusId && candidateIds.has(dupResult.kasusId) ? dupResult.kasusId : null;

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

export async function triggerAiAfterVerified(params: { kasusId: string; deps: AiHookDeps }): Promise<void> {
  await scoreAndApplyUrgency(params.kasusId, params.deps);
}

export async function triggerAiAfterReporterAdded(params: { kasusId: string; deps: AiHookDeps }): Promise<void> {
  await scoreAndApplyUrgency(params.kasusId, params.deps);
}

/** Hitung ulang prioritas setelah koreksi koordinator (gabung atau pisah) mengubah jumlah pelapor. */
export async function triggerAiRescore(params: { kasusId: string; deps: AiHookDeps }): Promise<void> {
  await scoreAndApplyUrgency(params.kasusId, params.deps);
}
