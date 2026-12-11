import { HOTSPOT_CONFIG } from '@/config/constants';
import { buildHotspotFacts, plainHotspotSummary, type HotspotFacts } from '@/domain/hotspot';
import type { AiService, HotspotSummaryItem } from '@/infrastructure/ai/contracts';
import { llmErrorCode } from '@/infrastructure/ai/llm-client';
import { BASELINE_MODEL } from '@/infrastructure/ai/stub-ai-service';
import type { AiRunRepository, HotspotSource } from '@/infrastructure/repositories/contracts';

/**
 * Ringkasan titik rawan (FR-63, Could). Kode menghitung semua angka; AI hanya menulis kalimatnya.
 * Dirancang untuk job terjadwal (bukan di dalam request halaman); hasilnya disimpan sebagai cache.
 */

export interface HotspotReportItem extends HotspotSummaryItem {
  facts: HotspotFacts;
}

export interface HotspotReport {
  generatedAt: string;
  lookbackDays: number;
  items: HotspotReportItem[];
}

export interface SummariseHotspotsDeps {
  source: HotspotSource;
  aiService: AiService;
  aiRuns: AiRunRepository;
}

export async function summariseHotspotsUseCase(
  input: { now: Date; lookbackDays?: number },
  deps: SummariseHotspotsDeps,
): Promise<HotspotReport> {
  const lookbackDays = input.lookbackDays ?? HOTSPOT_CONFIG.lookbackDays;
  const since = new Date(input.now.getTime() - lookbackDays * 24 * 3600 * 1000);
  const clusters = await deps.source.listHotspotClusters(since.toISOString());
  const facts = buildHotspotFacts(clusters);

  let summaries: HotspotSummaryItem[];
  try {
    const result = await deps.aiService.summariseHotspots({ hotspots: facts });
    summaries = result.items;
    if (!(result.model === BASELINE_MODEL && result.errorCode === null)) {
      await deps.aiRuns.logAiRun({ feature: 'hotspot', ...result }).catch(() => undefined);
    }
  } catch (err) {
    // Fallback FR-63: fakta ditampilkan sebagai daftar biasa
    summaries = facts.map((f) => ({ clusterId: f.clusterId, ...plainHotspotSummary(f), suggestion: null, source: 'code' }));
    await deps.aiRuns
      .logAiRun({
        feature: 'hotspot',
        model: 'unknown',
        latencyMs: 0,
        valid: false,
        usedFallback: true,
        errorCode: llmErrorCode(err),
      })
      .catch(() => undefined);
  }

  const byCluster = new Map(summaries.map((s) => [s.clusterId, s]));
  return {
    generatedAt: input.now.toISOString(),
    lookbackDays,
    items: facts.map((f) => {
      const summary = byCluster.get(f.clusterId) ?? {
        clusterId: f.clusterId,
        ...plainHotspotSummary(f),
        suggestion: null,
        source: 'code' as const,
      };
      return { ...summary, facts: f };
    }),
  };
}
