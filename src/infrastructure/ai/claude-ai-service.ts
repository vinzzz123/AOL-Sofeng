import type { z } from 'zod/v4';
import { AI_CONFIG, HOTSPOT_CONFIG } from '@/config/constants';
import { decideDuplicate } from '@/domain/duplicate-verdict';
import { plainHotspotSummary } from '@/domain/hotspot';
import { checkNumbers, collectAllowedNumbers, unknownRecordIds } from '@/domain/number-check';
import type { SeverityLevel } from '@/domain/types';
import { ageInDays, computeUrgencyScore } from '@/domain/urgency';
import type {
  AiCallMeta,
  AiService,
  CheckDuplicateInput,
  CheckDuplicateResult,
  ExplainScheduleInput,
  ExplainScheduleResult,
  HotspotSummaryItem,
  ScoreUrgencyInput,
  ScoreUrgencyResult,
  SummariseHotspotsInput,
  SummariseHotspotsResult,
} from './contracts';
import { estimateCostUsd } from './cost';
import type { EvidenceImageSource } from './evidence-images';
import {
  DUPLICATE_SYSTEM_PROMPT,
  DuplicateAnswerSchema,
  buildCandidateText,
  buildNewReportText,
} from './features/duplicate';
import { HOTSPOT_SYSTEM_PROMPT, HotspotSummarySchema, buildHotspotFactsText } from './features/hotspot-summary';
import {
  SCHEDULE_EXPLANATION_SYSTEM_PROMPT,
  ScheduleExplanationSchema,
  buildScheduleFactsText,
} from './features/schedule-explanation';
import { URGENCY_SYSTEM_PROMPT, UrgencyAnswerSchema, buildUrgencyText } from './features/urgency';
import { llmErrorCode, type LlmContentPart, type LlmImage, type StructuredLlm } from './llm-client';
import type { SpendingGuard } from './spending-guard';
import { StubAiService, baselineUrgencyReason } from './stub-ai-service';

type CallUsage = Pick<AiCallMeta, 'model' | 'latencyMs' | 'inputTokens' | 'outputTokens' | 'estimatedCostUsd'>;

type Attempt<T> =
  | { ok: true; data: T; usage: CallUsage }
  | { ok: false; errorCode: string; usage: CallUsage | null };

export interface ClaudeAiServiceDeps {
  llm: StructuredLlm;
  images: EvidenceImageSource;
  budget: SpendingGuard;
  /** Hasil kode bila AI tidak bisa dipakai (NFR-07). */
  fallback?: AiService;
  now?: () => number;
}

const imagePart = (image: LlmImage): LlmContentPart => ({ type: 'image', image });
const textPart = (text: string): LlmContentPart => ({ type: 'text', text });

/**
 * AiService berbasis Claude (FR-60, FR-61, FR-63, FR-64, FR-66). AI hanya mengisi kolom skema;
 * kode menghitung skor, memutuskan penautan lewat tabel keputusan, dan membuang teks dengan angka karangan.
 * Setiap kegagalan jatuh ke hasil kode dengan errorCode, dan biaya panggilan yang gagal tetap dicatat.
 */
export class ClaudeAiService implements AiService {
  private readonly fallback: AiService;
  private readonly now: () => number;

  constructor(private readonly deps: ClaudeAiServiceDeps) {
    this.fallback = deps.fallback ?? new StubAiService();
    this.now = deps.now ?? Date.now;
  }

  async scoreUrgency(input: ScoreUrgencyInput): Promise<ScoreUrgencyResult> {
    const ageDays = ageInDays(input.createdAt, this.now());
    const images = await this.loadImages((input.evidencePaths ?? []).slice(0, AI_CONFIG.maxImagesPerKasus));
    const content = [
      ...images.map(imagePart),
      textPart(
        buildUrgencyText({
          damageType: input.damageType,
          description: input.description,
          severity: input.severity,
          distinctReporters: input.distinctReporters,
          ageDays,
          photoCount: images.length,
        }),
      ),
    ];

    const attempt = await this.callStructured(UrgencyAnswerSchema, URGENCY_SYSTEM_PROMPT, content);
    if (!attempt.ok) return withFailure(await this.fallback.scoreUrgency(input), attempt);

    const { danger, severity_guess: severityGuess, reason } = attempt.data;
    const severity = input.severity ?? (severityGuess as SeverityLevel);
    const { score, label } = computeUrgencyScore({
      severity,
      danger,
      distinctReporters: input.distinctReporters,
      ageDays,
    });

    // Angka di alasan harus dari input: pelapor, hari, skala keparahan, bahaya, atau deskripsi warga.
    const allowed = collectAllowedNumbers(
      input.distinctReporters,
      ageDays,
      severity,
      severityGuess,
      danger,
      4,
      100,
      input.description,
    );
    const numbersOk = checkNumbers(reason, allowed).ok;

    return {
      score,
      label,
      reason: numbersOk
        ? reason.trim().slice(0, AI_CONFIG.reasonMaxChars)
        : baselineUrgencyReason({
            damageType: input.damageType,
            severity,
            distinctReporters: input.distinctReporters,
            ageDays,
          }),
      source: 'ai',
      dangerScore: danger,
      estimatedSeverity: severity,
      ...attempt.usage,
      usedFallback: false,
      valid: true,
      errorCode: numbersOk ? null : 'NUMBER_CHECK_FAILED',
    };
  }

  async checkDuplicate(input: CheckDuplicateInput): Promise<CheckDuplicateResult> {
    const candidates = [...input.candidates]
      .sort((a, b) => a.distanceMeters - b.distanceMeters)
      .slice(0, AI_CONFIG.maxCandidates);
    // Tanpa kandidat berarti kasus baru, tanpa memanggil AI (FR-61).
    if (candidates.length === 0) return this.fallback.checkDuplicate(input);

    const [newImages, candidateImages] = await Promise.all([
      this.loadImages((input.evidencePaths ?? []).slice(0, AI_CONFIG.maxImagesPerKasus)),
      Promise.all(
        candidates.map((c) => this.loadImages((c.evidencePaths ?? []).slice(0, AI_CONFIG.maxImagesPerCandidate))),
      ),
    ]);

    const content: LlmContentPart[] = [
      ...newImages.map(imagePart),
      textPart(
        buildNewReportText({ damageType: input.damageType, description: input.description, photoCount: newImages.length }),
      ),
    ];
    candidates.forEach((candidate, i) => {
      const images = candidateImages[i] ?? [];
      content.push(
        textPart(
          buildCandidateText({
            kasusId: candidate.kasusId,
            damageType: candidate.damageType,
            status: candidate.status,
            distanceMeters: candidate.distanceMeters,
            distinctReporters: candidate.distinctReporters,
            description: candidate.description ?? null,
            hasPhoto: images.length > 0,
          }),
        ),
        ...images.map(imagePart),
      );
    });

    const attempt = await this.callStructured(DuplicateAnswerSchema, DUPLICATE_SYSTEM_PROMPT, content);
    if (!attempt.ok) return withFailure(await this.fallback.checkDuplicate(input), attempt);

    const decision = decideDuplicate(
      {
        answer: attempt.data.answer,
        confidence: attempt.data.confidence,
        matchedKasusId: attempt.data.matched_kasus_id,
      },
      candidates.map((c) => c.kasusId),
    );
    if (decision === null) {
      return withFailure(await this.fallback.checkDuplicate(input), {
        errorCode: 'AI_UNKNOWN_CANDIDATE',
        usage: attempt.usage,
      });
    }

    return {
      verdict: decision.verdict,
      kasusId: decision.kasusId,
      confidence: decision.similarityScore,
      reason: attempt.data.reason.trim().slice(0, AI_CONFIG.reasonMaxChars),
      aiAnswer: attempt.data.answer,
      ...attempt.usage,
      usedFallback: false,
      valid: true,
      errorCode: null,
    };
  }

  async explainSchedule(input: ExplainScheduleInput): Promise<ExplainScheduleResult> {
    if (input.planned.length === 0 && input.unplaced.length === 0) return this.fallback.explainSchedule(input);

    const facts = buildScheduleFactsText(input);
    const attempt = await this.callStructured(ScheduleExplanationSchema, SCHEDULE_EXPLANATION_SYSTEM_PROMPT, [
      textPart(facts),
    ]);
    if (!attempt.ok) return withFailure(await this.fallback.explainSchedule(input), attempt);

    const text = attempt.data.explanation.trim();
    const knownIds = [...input.planned.map((p) => p.kasusId), ...input.unplaced.map((u) => u.kasusId)];
    const passes = checkNumbers(text, collectAllowedNumbers(facts)).ok && unknownRecordIds(text, knownIds).length === 0;

    return {
      text: passes ? text : null,
      ...attempt.usage,
      usedFallback: !passes,
      valid: true,
      errorCode: passes ? null : 'NUMBER_CHECK_FAILED',
    };
  }

  async summariseHotspots(input: SummariseHotspotsInput): Promise<SummariseHotspotsResult> {
    if (input.hotspots.length === 0) return this.fallback.summariseHotspots(input);

    const attempt = await this.callStructured(HotspotSummarySchema, HOTSPOT_SYSTEM_PROMPT, [
      textPart(buildHotspotFactsText(input.hotspots)),
    ]);
    if (!attempt.ok) return withFailure(await this.fallback.summariseHotspots(input), attempt);

    let replaced = 0;
    const items: HotspotSummaryItem[] = input.hotspots.map((facts) => {
      const aiItem = attempt.data.items.find((item) => item.cluster_id === facts.clusterId);
      const allowed = collectAllowedNumbers(buildHotspotFactsText([facts]), HOTSPOT_CONFIG.quickReturnDays);
      const suggestion = aiItem?.suggestion?.trim() || null;
      const texts = [aiItem?.headline ?? '', aiItem?.summary ?? '', suggestion ?? ''].join(' ');
      if (!aiItem || !checkNumbers(texts, allowed).ok) {
        replaced += 1;
        return { clusterId: facts.clusterId, ...plainHotspotSummary(facts), suggestion: null, source: 'code' };
      }
      return {
        clusterId: facts.clusterId,
        headline: aiItem.headline.trim(),
        summary: aiItem.summary.trim(),
        suggestion: suggestion && !suggestion.startsWith('Saran:') ? `Saran: ${suggestion}` : suggestion,
        source: 'ai',
      };
    });

    return {
      items,
      ...attempt.usage,
      usedFallback: replaced === input.hotspots.length,
      valid: true,
      errorCode: replaced > 0 ? 'NUMBER_CHECK_FAILED' : null,
    };
  }

  /** Foto bersifat pelengkap: bila URL gagal dibuat, AI tetap jalan dengan teks saja. */
  private async loadImages(paths: readonly string[]): Promise<LlmImage[]> {
    if (paths.length === 0) return [];
    try {
      return await this.deps.images.imagesFor(paths);
    } catch {
      return [];
    }
  }

  private async callStructured<S extends z.ZodType>(
    schema: S,
    system: string,
    content: LlmContentPart[],
  ): Promise<Attempt<z.infer<S>>> {
    try {
      if (!(await this.deps.budget.isWithinBudget())) {
        return { ok: false, errorCode: 'AI_BUDGET_EXCEEDED', usage: null };
      }
    } catch {
      // Gagal memeriksa biaya: tutup aman ke kode daripada berisiko melewati batas.
      return { ok: false, errorCode: 'AI_BUDGET_CHECK_FAILED', usage: null };
    }

    const startedAt = this.now();
    let response;
    try {
      response = await this.deps.llm.generate({ system, content, schema });
    } catch (err) {
      const errorCode = llmErrorCode(err);
      // ai_runs hanya menyimpan kode; alasan dari API (mis. "Only HTTPS URLs are supported.") ditulis ke log server
      // supaya kegagalan bisa didiagnosis tanpa mengulang panggilan berbayar (temuan uji browser F5).
      console.warn(JSON.stringify({ scope: 'ai', event: 'llm_call_failed', model: this.deps.llm.model, errorCode, message: errorMessage(err) }));
      return {
        ok: false,
        errorCode,
        usage: {
          model: this.deps.llm.model,
          latencyMs: this.now() - startedAt,
          inputTokens: 0,
          outputTokens: 0,
          estimatedCostUsd: 0,
        },
      };
    }

    const usage: CallUsage = {
      model: response.model,
      latencyMs: response.latencyMs,
      inputTokens: response.inputTokens,
      outputTokens: response.outputTokens,
      estimatedCostUsd: estimateCostUsd(response.model, response.inputTokens, response.outputTokens),
    };

    if (response.stopReason === 'refusal') return { ok: false, errorCode: 'AI_REFUSED', usage };
    if (response.stopReason === 'max_tokens') return { ok: false, errorCode: 'AI_TRUNCATED', usage };
    if (!response.rawText) return { ok: false, errorCode: 'AI_EMPTY_ANSWER', usage };

    let json: unknown;
    try {
      json = JSON.parse(response.rawText);
    } catch {
      return { ok: false, errorCode: 'AI_INVALID_JSON', usage };
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) return { ok: false, errorCode: 'AI_SCHEMA_MISMATCH', usage };
    return { ok: true, data: parsed.data, usage };
  }
}

/** Hasil kode, ditandai sebagai fallback, dengan biaya panggilan AI yang gagal (bila ada) untuk log. */
function withFailure<T extends AiCallMeta>(fallbackResult: T, attempt: { errorCode: string; usage: CallUsage | null }): T {
  return {
    ...fallbackResult,
    ...(attempt.usage ?? {}),
    usedFallback: true,
    valid: false,
    errorCode: attempt.errorCode,
  };
}

/** Pesan galat singkat untuk log; tanpa isi permintaan (foto atau teks warga) dan tanpa kunci API. */
function errorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  return raw.length > 300 ? `${raw.slice(0, 300)}…` : raw;
}
