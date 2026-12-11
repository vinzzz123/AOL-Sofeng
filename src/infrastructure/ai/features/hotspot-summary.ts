import { z } from 'zod/v4';
import { HOTSPOT_CONFIG } from '@/config/constants';
import type { HotspotFacts } from '@/domain/hotspot';
import { PRIVACY_RULE } from './shared';

/** Jawaban AI untuk FR-63: kalimat dari angka yang dihitung kode; saran opsional ditandai sebagai saran. */
export const HotspotSummarySchema = z.object({
  items: z.array(
    z.object({
      cluster_id: z.string(),
      headline: z.string().min(1).max(80),
      summary: z.string().min(1).max(300),
      suggestion: z.string().max(200).nullable(),
    }),
  ),
});

export type HotspotSummaryPayload = z.infer<typeof HotspotSummarySchema>;

export const HOTSPOT_SYSTEM_PROMPT = `You summarise places where neighbourhood damage keeps coming back, for the RW coordinator. Code has already computed every number; you only put them into words.

For each hotspot write:
- headline: at most 80 characters, naming the place and the main damage type.
- summary: at most 3 sentences and 300 characters. Always state how many cases it is based on. Mention repeats after a repair, repeats within ${HOTSPOT_CONFIG.quickReturnDays} days, and the average days to repair compared with the area average, when those facts exist.
- suggestion: one optional idea for a more lasting repair, starting with "Saran:", or null. It is only a suggestion; the coordinator decides.

Return one item per hotspot with cluster_id copied exactly. Use only numbers that appear in the facts. Name places and counts, never people, and do not blame anyone.
${PRIVACY_RULE}`;

export function buildHotspotFactsText(hotspots: readonly HotspotFacts[]): string {
  return hotspots
    .map((h) => {
      const types = h.damageTypes.map((t) => `${t.label}: ${t.count}`).join('; ');
      const returns = h.fixToReturnDays.length > 0 ? h.fixToReturnDays.join(', ') : '-';
      return `<titik_rawan cluster_id="${h.clusterId}">
Tempat: ${h.areaLabel}
Jumlah kasus: ${h.caseCount}
Jenis kerusakan: ${types}
Muncul lagi setelah diperbaiki: ${h.repeatsAfterFix} kali
Muncul lagi dalam ${HOTSPOT_CONFIG.quickReturnDays} hari: ${h.quickReturns} kali
Hari dari selesai ke muncul lagi: ${returns}
Kasus selesai: ${h.finishedCount}
Rata-rata hari lapor sampai selesai: ${h.avgDaysReportToFix ?? '-'}
Rata-rata wilayah: ${h.areaAvgDaysReportToFix ?? '-'}
</titik_rawan>`;
    })
    .join('\n');
}
