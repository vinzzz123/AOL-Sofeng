import Anthropic from '@anthropic-ai/sdk';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AI_CONFIG } from '@/config/constants';
import type { AiRunRepository } from '@/infrastructure/repositories/contracts';
import { ClaudeAiService } from './claude-ai-service';
import type { AiService } from './contracts';
import { SupabaseEvidenceImageSource } from './evidence-images';
import { AnthropicStructuredLlm } from './llm-client';
import { DailySpendingGuard } from './spending-guard';
import { StubAiService } from './stub-ai-service';

/** Sumber env sebagai peta string biasa, agar mudah diuji tanpa NODE_ENV. */
export type AiEnvSource = Readonly<Record<string, string | undefined>>;

export interface AiEnvConfig {
  apiKey: string | null;
  model: string;
  dailyBudgetUsd: number;
}

/** Konfigurasi AI dari environment (NFR-09: kunci hanya di server). Nilai contoh dari .env.example dianggap kosong. */
export function readAiEnv(env: AiEnvSource = process.env): AiEnvConfig {
  const rawKey = env.ANTHROPIC_API_KEY?.trim() ?? '';
  const apiKey = rawKey.length > 0 && !rawKey.startsWith('your-') ? rawKey : null;
  const model = env.ANTHROPIC_MODEL?.trim() || AI_CONFIG.defaultModel;
  const budget = Number(env.AI_DAILY_BUDGET_USD);
  const dailyBudgetUsd =
    env.AI_DAILY_BUDGET_USD !== undefined && Number.isFinite(budget) && budget >= 0 ? budget : AI_CONFIG.dailyBudgetUsd;
  return { apiKey, model, dailyBudgetUsd };
}

/**
 * Layanan AI untuk route server: Claude bila kunci API ada, selain itu StubAiService (skor dan aturan kode),
 * sehingga aplikasi tetap jalan tanpa kunci (NFR-07).
 */
export function createAiService(
  deps: { adminClient: SupabaseClient; aiRuns: AiRunRepository },
  env: AiEnvSource = process.env,
): AiService {
  if (typeof window !== 'undefined') {
    throw new Error('createAiService hanya boleh dipanggil di sisi server');
  }

  const config = readAiEnv(env);
  if (config.apiKey === null) {
    return new StubAiService();
  }

  const client = new Anthropic({ apiKey: config.apiKey });
  return new ClaudeAiService({
    llm: new AnthropicStructuredLlm(client, { model: config.model }),
    images: new SupabaseEvidenceImageSource(deps.adminClient),
    budget: new DailySpendingGuard(deps.aiRuns, config.dailyBudgetUsd),
  });
}
