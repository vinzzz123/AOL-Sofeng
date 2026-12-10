import { describe, expect, it } from 'vitest';
import { SERVICE_AREA_BOUNDS } from '@/config/constants';
import {
  evaluateWorkerArrivalDistance,
  haversineMeters,
  isValidCoordinate,
  isWithinServiceArea,
} from '@/domain/geo';

function offsetLatMeters(lat: number, meters: number): number {
  return lat + meters / 111_195;
}

describe('Domain Geo & Arrival Check', () => {
  it('menolak koordinat tidak valid dan titik null-island (0, 0)', () => {
    expect(isValidCoordinate(0, 0)).toBe(false);
    expect(isValidCoordinate(Number.NaN, 106.78)).toBe(false);
    expect(isValidCoordinate(-91, 106.78)).toBe(false);
    expect(isValidCoordinate(-6.2, 181)).toBe(false);
    expect(isValidCoordinate(-6.2005, 106.7825)).toBe(true);
  });

  it('memvalidasi batas wilayah layanan RW (FR-12)', () => {
    expect(isWithinServiceArea(-6.2005, 106.7825).valid).toBe(true);
    expect(
      isWithinServiceArea(SERVICE_AREA_BOUNDS.minLat, SERVICE_AREA_BOUNDS.maxLng).valid,
    ).toBe(true);

    const outside = isWithinServiceArea(-6.3, 106.7825);
    expect(outside.valid).toBe(false);
    expect(outside.reason).toContain('di luar batas wilayah');
  });

  it('menghitung jarak haversine dengan akurat', () => {
    expect(haversineMeters(-6.2005, 106.7825, -6.2005, 106.7825)).toBe(0);
    const lat99 = offsetLatMeters(-6.2005, 99);
    const dist = haversineMeters(-6.2005, 106.7825, lat99, 106.7825);
    expect(dist).toBeGreaterThan(98);
    expect(dist).toBeLessThan(100);
  });

  it('menandai warning hanya jika jarak kedatangan petugas > 100 m tanpa menolak (FR-33)', () => {
    const baseLat = -6.2005;
    const baseLng = 106.7825;

    const pass99 = evaluateWorkerArrivalDistance(
      baseLat,
      baseLng,
      offsetLatMeters(baseLat, 99),
      baseLng,
    );
    expect(pass99.withinThreshold).toBe(true);
    expect(pass99.needsWarningFlag).toBe(false);
    expect(pass99.warningMessage).toBeNull();

    const fail101 = evaluateWorkerArrivalDistance(
      baseLat,
      baseLng,
      offsetLatMeters(baseLat, 101),
      baseLng,
    );
    expect(fail101.withinThreshold).toBe(false);
    expect(fail101.needsWarningFlag).toBe(true);
    expect(fail101.warningMessage).toContain('100 m');
  });
});
