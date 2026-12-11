import { describe, expect, it } from 'vitest';
import {
  averageReportToFixDays,
  buildHotspotFacts,
  clusterByDistance,
  computeHotspotFacts,
  fixToReturnDays,
  plainHotspotSummary,
  rankHotspots,
  type HotspotCase,
} from '@/domain/hotspot';

function kasus(
  kasusId: string,
  createdAt: string,
  finishedAt: string | null,
  overrides: Partial<HotspotCase> = {},
): HotspotCase {
  return {
    kasusId,
    damageType: 'saluran_tersumbat',
    status: finishedAt ? 'SELESAI' : 'DILAPORKAN',
    createdAt,
    finishedAt,
    addressHint: 'Gang Melati',
    lat: -6.2045,
    lng: 106.779,
    ...overrides,
  };
}

// Got Gang Melati muncul tiga kali; satu lampu mati di titik yang sama (jenis lain, tidak dihitung sebagai pengulangan)
const MELATI = [
  kasus('KS-0001', '2026-11-01T00:00:00.000Z', '2026-11-03T00:00:00.000Z'),
  kasus('KS-0002', '2026-11-13T00:00:00.000Z', '2026-11-15T00:00:00.000Z'),
  kasus('KS-0003', '2026-12-25T00:00:00.000Z', null),
  kasus('KS-0004', '2026-11-20T00:00:00.000Z', '2026-11-28T00:00:00.000Z', { damageType: 'lampu_mati', addressHint: null }),
];

describe('Ukuran waktu titik rawan FR-62/FR-63', () => {
  it('menghitung hari dari selesai sampai kerusakan jenis sama muncul lagi', () => {
    // KS-0001 selesai 3 Nov -> KS-0002 13 Nov = 10 hari; KS-0002 selesai 15 Nov -> KS-0003 25 Des = 40 hari
    expect(fixToReturnDays(MELATI)).toEqual([10, 40]);
  });

  it('menghitung rata-rata hari dari lapor sampai selesai', () => {
    // 2, 2, 8 hari
    expect(averageReportToFixDays(MELATI)).toBe(4);
    expect(averageReportToFixDays([kasus('KS-0009', '2026-11-01T00:00:00.000Z', null)])).toBeNull();
  });

  it('menandai pengulangan dalam 30 hari sebagai perbaikan yang tidak bertahan, dan membandingkan dengan rata-rata wilayah', () => {
    const facts = computeHotspotFacts({ clusterId: 'H-KS-0001', cases: MELATI }, 3);
    expect(facts.caseCount).toBe(4);
    expect(facts.repeatsAfterFix).toBe(2);
    expect(facts.quickReturns).toBe(1);
    expect(facts.finishedCount).toBe(3);
    expect(facts.avgDaysReportToFix).toBe(4);
    expect(facts.slowerThanArea).toBe(true);
    expect(facts.areaLabel).toBe('Gang Melati');
    expect(facts.damageTypes[0]).toMatchObject({ damageType: 'saluran_tersumbat', count: 3 });
  });

  it('mengelompokkan kasus dalam radius dan memberi peringkat jumlah kasus lalu pengulangan', () => {
    const far = kasus('KS-0050', '2026-11-05T00:00:00.000Z', null, { lat: -6.21, lng: 106.79, addressHint: 'Jl. Kenanga' });
    const farTwin = kasus('KS-0051', '2026-11-06T00:00:00.000Z', null, { lat: -6.21001, lng: 106.79001, addressHint: 'Jl. Kenanga' });
    const clusters = clusterByDistance([...MELATI, far, farTwin], 50);
    expect(clusters).toHaveLength(2);

    const facts = buildHotspotFacts(clusters);
    expect(facts.map((f) => f.areaLabel)).toEqual(['Gang Melati', 'Jl. Kenanga']);
    expect(rankHotspots(facts, 1)).toHaveLength(1);
  });

  it('mengabaikan klaster yang hanya berisi satu kasus', () => {
    const lone = kasus('KS-0099', '2026-11-05T00:00:00.000Z', null, { lat: -6.199, lng: 106.771 });
    expect(buildHotspotFacts(clusterByDistance([lone]))).toEqual([]);
  });

  it('ringkasan kode (fallback) memuat jumlah kasus yang menjadi dasarnya', () => {
    const facts = computeHotspotFacts({ clusterId: 'H-KS-0001', cases: MELATI }, 3);
    const summary = plainHotspotSummary(facts);
    expect(summary.headline).toBe('Titik rawan di Gang Melati');
    expect(summary.summary).toContain('4 kasus');
    expect(summary.summary).toContain('2 kali muncul lagi');
    expect(summary.summary).toContain('rata-rata wilayah 3 hari');
  });
});
