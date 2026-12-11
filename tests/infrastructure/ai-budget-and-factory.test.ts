import { describe, expect, it } from 'vitest';
import { estimateCostUsd } from '@/infrastructure/ai/cost';
import { createAiService, readAiEnv } from '@/infrastructure/ai/factory';
import { ClaudeAiService } from '@/infrastructure/ai/claude-ai-service';
import { DailySpendingGuard } from '@/infrastructure/ai/spending-guard';
import { StubAiService } from '@/infrastructure/ai/stub-ai-service';
import { InMemoryKasusRepository } from '@/infrastructure/repositories/in-memory-kasus-repository';
import type { SupabaseClient } from '@supabase/supabase-js';

describe('Batas biaya harian AI (FR-66, NFR-07)', () => {
  it('menjumlah biaya sejak tengah malam WIB dan menutup AI saat batas tercapai', async () => {
    const calls: string[] = [];
    let spent = 0;
    const aiRuns = {
      async sumEstimatedCostSince(sinceIso: string) {
        calls.push(sinceIso);
        return spent;
      },
    };
    // 11 Des 2026 pukul 02.00 WIB = 10 Des 19.00 UTC; tengah malam WIB = 10 Des 17.00 UTC
    const guard = new DailySpendingGuard(aiRuns, 3, () => new Date('2026-12-10T19:00:00.000Z'));

    expect(await guard.isWithinBudget()).toBe(true);
    expect(calls[0]).toBe('2026-12-10T17:00:00.000Z');
    spent = 2.99;
    expect(await guard.isWithinBudget()).toBe(true);
    spent = 3;
    expect(await guard.isWithinBudget()).toBe(false);
  });

  it('repositori di memori menjumlah biaya ai_runs sejak waktu tertentu', async () => {
    const repo = new InMemoryKasusRepository();
    await repo.logAiRun({ feature: 'urgency', model: 'claude-opus-5-5', latencyMs: 1, valid: true, estimatedCostUsd: 0.02 });
    await repo.logAiRun({ feature: 'duplicate', model: 'claude-opus-5-5', latencyMs: 1, valid: true, estimatedCostUsd: 0.015 });
    expect(await repo.sumEstimatedCostSince('2000-01-01T00:00:00.000Z')).toBeCloseTo(0.035);
    expect(await repo.sumEstimatedCostSince('2999-01-01T00:00:00.000Z')).toBe(0);
  });
});

describe('Estimasi biaya dan konfigurasi AI', () => {
  it('memakai tarif model; model tak dikenal memakai tarif tertinggi', () => {
    expect(estimateCostUsd('claude-opus-5-5', 1_000_000, 0)).toBe(4);
    expect(estimateCostUsd('claude-opus-5-5', 0, 1_000_000)).toBe(20);
    expect(estimateCostUsd('model-baru', 1_000_000, 0)).toBe(5);
  });

  it('membaca env: kunci contoh dianggap kosong, model dan batas biaya bisa diganti', () => {
    expect(readAiEnv({ ANTHROPIC_API_KEY: 'your-anthropic-api-key' }).apiKey).toBeNull();
    expect(readAiEnv({})).toEqual({ apiKey: null, model: 'claude-opus-5-5', dailyBudgetUsd: 3 });
    expect(
      readAiEnv({ ANTHROPIC_API_KEY: 'sk-ant-test', ANTHROPIC_MODEL: 'claude-sonnet-5-5', AI_DAILY_BUDGET_USD: '0.5' }),
    ).toEqual({ apiKey: 'sk-ant-test', model: 'claude-sonnet-5-5', dailyBudgetUsd: 0.5 });
    expect(readAiEnv({ AI_DAILY_BUDGET_USD: 'banyak' }).dailyBudgetUsd).toBe(3);
  });

  it('tanpa kunci API memakai StubAiService; dengan kunci memakai Claude', () => {
    const deps = { adminClient: {} as SupabaseClient, aiRuns: new InMemoryKasusRepository() };
    expect(createAiService(deps, {})).toBeInstanceOf(StubAiService);
    expect(createAiService(deps, { ANTHROPIC_API_KEY: 'sk-ant-test' })).toBeInstanceOf(ClaudeAiService);
  });
});
