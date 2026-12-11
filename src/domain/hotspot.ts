import { DAMAGE_TYPE_LABELS, HOTSPOT_CONFIG } from '@/config/constants';
import { haversineMeters } from './geo';
import type { DamageType, KasusStatus } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Satu kasus di dalam klaster lokasi. `finishedAt` = waktu status SELESAI, bila ada. */
export interface HotspotCase {
  kasusId: string;
  damageType: DamageType;
  status: KasusStatus;
  createdAt: string;
  finishedAt: string | null;
  addressHint: string | null;
  lat: number;
  lng: number;
}

/** Klaster dari kueri lokasi (PostGIS ST_ClusterDBSCAN di Supabase, atau clusterByDistance di memori). */
export interface HotspotCluster {
  clusterId: string;
  cases: HotspotCase[];
}

export interface HotspotFacts {
  clusterId: string;
  areaLabel: string;
  lat: number;
  lng: number;
  caseCount: number;
  damageTypes: Array<{ damageType: DamageType; label: string; count: number }>;
  /** Kasus yang muncul lagi (jenis sama) setelah kasus sebelumnya SELESAI. */
  repeatsAfterFix: number;
  /** Hari dari SELESAI ke kasus berikutnya dengan jenis sama, per kejadian berulang. */
  fixToReturnDays: number[];
  /** Kejadian berulang dalam batas hari (perbaikan tidak bertahan). */
  quickReturns: number;
  finishedCount: number;
  avgDaysReportToFix: number | null;
  areaAvgDaysReportToFix: number | null;
  slowerThanArea: boolean;
}

export function daysBetween(fromIso: string, toIso: string): number {
  const days = (Date.parse(toIso) - Date.parse(fromIso)) / DAY_MS;
  return Math.round(days * 10) / 10;
}

/** Rata-rata hari dari DILAPORKAN ke SELESAI (FR-62); null bila belum ada kasus selesai. */
export function averageReportToFixDays(cases: readonly HotspotCase[]): number | null {
  const durations = cases
    .filter((c) => c.finishedAt !== null)
    .map((c) => daysBetween(c.createdAt, c.finishedAt as string));
  if (durations.length === 0) return null;
  return Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10;
}

/** Hari dari perbaikan selesai sampai kerusakan jenis sama muncul lagi di klaster yang sama. */
export function fixToReturnDays(cases: readonly HotspotCase[]): number[] {
  const sorted = [...cases].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const result: number[] = [];
  for (const fixed of sorted) {
    if (fixed.finishedAt === null) continue;
    const finishedMs = Date.parse(fixed.finishedAt);
    const next = sorted.find(
      (c) => c.kasusId !== fixed.kasusId && c.damageType === fixed.damageType && Date.parse(c.createdAt) > finishedMs,
    );
    if (next) result.push(daysBetween(fixed.finishedAt, next.createdAt));
  }
  return result;
}

function mostCommonAddress(cases: readonly HotspotCase[]): string | null {
  const counts = new Map<string, number>();
  for (const c of cases) {
    const hint = c.addressHint?.trim();
    if (hint) counts.set(hint, (counts.get(hint) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  for (const [hint, count] of counts) {
    if (count > bestCount) {
      best = hint;
      bestCount = count;
    }
  }
  return best;
}

export function computeHotspotFacts(
  cluster: HotspotCluster,
  areaAvgDaysReportToFix: number | null,
  quickReturnDays: number = HOTSPOT_CONFIG.quickReturnDays,
): HotspotFacts {
  const { cases } = cluster;
  const lat = cases.reduce((sum, c) => sum + c.lat, 0) / cases.length;
  const lng = cases.reduce((sum, c) => sum + c.lng, 0) / cases.length;

  const typeCounts = new Map<DamageType, number>();
  for (const c of cases) typeCounts.set(c.damageType, (typeCounts.get(c.damageType) ?? 0) + 1);
  const damageTypes = [...typeCounts.entries()]
    .map(([damageType, count]) => ({ damageType, label: DAMAGE_TYPE_LABELS[damageType], count }))
    .sort((a, b) => b.count - a.count || a.damageType.localeCompare(b.damageType));

  const returns = fixToReturnDays(cases);
  const avg = averageReportToFixDays(cases);

  return {
    clusterId: cluster.clusterId,
    areaLabel: mostCommonAddress(cases) ?? `sekitar ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    lat,
    lng,
    caseCount: cases.length,
    damageTypes,
    repeatsAfterFix: returns.length,
    fixToReturnDays: returns,
    quickReturns: returns.filter((d) => d <= quickReturnDays).length,
    finishedCount: cases.filter((c) => c.finishedAt !== null).length,
    avgDaysReportToFix: avg,
    areaAvgDaysReportToFix,
    slowerThanArea: avg !== null && areaAvgDaysReportToFix !== null && avg > areaAvgDaysReportToFix,
  };
}

/** Peringkat titik rawan: jumlah kasus, lalu pengulangan; hanya N teratas yang dikirim ke AI. */
export function rankHotspots(facts: readonly HotspotFacts[], topN: number = HOTSPOT_CONFIG.topN): HotspotFacts[] {
  return [...facts]
    .sort(
      (a, b) =>
        b.caseCount - a.caseCount ||
        b.repeatsAfterFix - a.repeatsAfterFix ||
        a.clusterId.localeCompare(b.clusterId),
    )
    .slice(0, topN);
}

/** Dari klaster mentah ke fakta titik rawan teratas, termasuk rata-rata waktu perbaikan seluruh wilayah. */
export function buildHotspotFacts(
  clusters: readonly HotspotCluster[],
  options: { minCases?: number; topN?: number } = {},
): HotspotFacts[] {
  const minCases = options.minCases ?? HOTSPOT_CONFIG.minCasesPerHotspot;
  const areaAvg = averageReportToFixDays(clusters.flatMap((c) => c.cases));
  const facts = clusters
    .filter((c) => c.cases.length >= minCases)
    .map((c) => computeHotspotFacts(c, areaAvg));
  return rankHotspots(facts, options.topN);
}

/**
 * Pengelompokan sederhana berbasis jarak (single linkage) untuk repositori di memori dan uji.
 * Di Supabase, padanannya ST_ClusterDBSCAN(geom, eps, minpoints) pada kolom geografi kasus.
 */
export function clusterByDistance(
  cases: readonly HotspotCase[],
  radiusMeters: number = HOTSPOT_CONFIG.clusterRadiusMeters,
): HotspotCluster[] {
  const parent = cases.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]!]!;
      i = parent[i]!;
    }
    return i;
  };
  for (let i = 0; i < cases.length; i += 1) {
    for (let j = i + 1; j < cases.length; j += 1) {
      const a = cases[i]!;
      const b = cases[j]!;
      if (haversineMeters(a.lat, a.lng, b.lat, b.lng) <= radiusMeters) {
        parent[find(i)] = find(j);
      }
    }
  }
  const groups = new Map<number, HotspotCase[]>();
  cases.forEach((c, i) => {
    const root = find(i);
    groups.set(root, [...(groups.get(root) ?? []), c]);
  });
  return [...groups.values()].map((group) => {
    const ids = group.map((c) => c.kasusId).sort();
    return { clusterId: `H-${ids[0]}`, cases: group };
  });
}

/** Ringkasan kode (fallback FR-63): dipakai bila AI gagal atau teks AI tidak lolos pemeriksaan angka. */
export function plainHotspotSummary(facts: HotspotFacts): { headline: string; summary: string } {
  const types = facts.damageTypes.map((t) => `${t.label} (${t.count})`).join(', ');
  const parts = [`${facts.caseCount} kasus: ${types}.`];
  if (facts.repeatsAfterFix > 0) {
    parts.push(
      `${facts.repeatsAfterFix} kali muncul lagi setelah diperbaiki, ${facts.quickReturns} di antaranya dalam ${HOTSPOT_CONFIG.quickReturnDays} hari.`,
    );
  }
  if (facts.avgDaysReportToFix !== null) {
    const comparison =
      facts.areaAvgDaysReportToFix !== null
        ? ` (rata-rata wilayah ${facts.areaAvgDaysReportToFix} hari)`
        : '';
    parts.push(`Rata-rata selesai ${facts.avgDaysReportToFix} hari${comparison}.`);
  }
  return { headline: `Titik rawan di ${facts.areaLabel}`, summary: parts.join(' ') };
}
