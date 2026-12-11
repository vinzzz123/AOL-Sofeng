import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { z } from 'zod/v4';
import { AI_CONFIG } from '@/config/constants';

/**
 * Gambar untuk AI. Di aplikasi: URL bertanda tangan singkat dari storage (foto tidak dibuffer di server).
 * Base64 hanya untuk set akurasi yang membaca foto lokal (evals/photos).
 */
export type LlmImage =
  | { url: string }
  | { base64: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' };

export type LlmContentPart = { type: 'text'; text: string } | { type: 'image'; image: LlmImage };

export interface StructuredRequest {
  system: string;
  content: LlmContentPart[];
  /** Skema jawaban; dikirim sebagai format keluaran terstruktur dan divalidasi lagi oleh pemanggil. */
  schema: z.ZodType;
}

export interface StructuredResponse {
  /** Teks JSON mentah dari model; pemanggil yang mem-parse dan memvalidasinya. */
  rawText: string | null;
  stopReason: string | null;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

/** Port panggilan model: layanan AI bergantung pada antarmuka ini, uji memakai tiruan. */
export interface StructuredLlm {
  readonly model: string;
  generate(request: StructuredRequest): Promise<StructuredResponse>;
}

/** Galat panggilan model yang sudah dipetakan ke kode stabil untuk log ai_runs. */
export class LlmCallError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'LlmCallError';
  }
}

export function llmErrorCode(err: unknown): string {
  if (err instanceof LlmCallError) return err.code;
  if (err instanceof Anthropic.APIConnectionTimeoutError) return 'AI_TIMEOUT';
  if (err instanceof Anthropic.APIConnectionError) return 'AI_CONNECTION';
  if (err instanceof Anthropic.AuthenticationError) return 'AI_AUTH';
  if (err instanceof Anthropic.RateLimitError) return 'AI_RATE_LIMITED';
  if (err instanceof Anthropic.BadRequestError) return 'AI_BAD_REQUEST';
  if (err instanceof Anthropic.APIError) return `AI_HTTP_${err.status ?? 'UNKNOWN'}`;
  return 'AI_UNKNOWN_ERROR';
}

export interface AnthropicStructuredLlmOptions {
  model: string;
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  timeoutMs?: number;
  maxRetries?: number;
  maxOutputTokens?: number;
}

/**
 * Adapter Claude lewat SDK resmi, hanya di server (NFR-09). Satu permintaan per panggilan:
 * keluaran terstruktur sesuai skema Zod, batas waktu, satu kali ulang dari SDK untuk galat
 * jaringan/429/5xx, dan fallback model di sisi server bila model utama menolak permintaan.
 */
export class AnthropicStructuredLlm implements StructuredLlm {
  readonly model: string;
  private readonly effort: NonNullable<AnthropicStructuredLlmOptions['effort']>;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;
  private readonly maxOutputTokens: number;

  constructor(
    private readonly client: Anthropic,
    options: AnthropicStructuredLlmOptions,
  ) {
    this.model = options.model;
    this.effort = options.effort ?? AI_CONFIG.effort;
    this.timeoutMs = options.timeoutMs ?? AI_CONFIG.timeoutMs;
    this.maxRetries = options.maxRetries ?? AI_CONFIG.maxRetries;
    this.maxOutputTokens = options.maxOutputTokens ?? AI_CONFIG.maxOutputTokens;
  }

  async generate(request: StructuredRequest): Promise<StructuredResponse> {
    const startedAt = Date.now();
    const content: Anthropic.Beta.BetaContentBlockParam[] = request.content.map((part) =>
      part.type === 'text'
        ? { type: 'text', text: part.text }
        : {
            type: 'image',
            source:
              'url' in part.image
                ? { type: 'url', url: part.image.url }
                : { type: 'base64', media_type: part.image.mediaType, data: part.image.base64 },
          },
    );

    const response = await this.client.beta.messages.create(
      {
        model: this.model,
        max_tokens: this.maxOutputTokens,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: request.system,
        messages: [{ role: 'user', content }],
        output_config: { effort: this.effort, format: zodOutputFormat(request.schema) },
      },
      { timeout: this.timeoutMs, maxRetries: this.maxRetries },
    );

    const rawText = response.content
      .flatMap((block) => (block.type === 'text' ? [block.text] : []))
      .join('')
      .trim();

    const usage = response.usage;
    return {
      rawText: rawText.length > 0 ? rawText : null,
      stopReason: response.stop_reason,
      model: response.model,
      inputTokens:
        usage.input_tokens + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
      outputTokens: usage.output_tokens,
      latencyMs: Date.now() - startedAt,
    };
  }
}
