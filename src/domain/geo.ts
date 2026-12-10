import {
  GPS_VERIFICATION_WARNING_METERS,
  SERVICE_AREA_BOUNDS,
  type ServiceAreaBounds,
} from '@/config/constants';

const EARTH_RADIUS_METERS = 6_371_000;

export function isValidCoordinate(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return false;
  }
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return false;
  }
  // Tolak titik null-island (0, 0) akibat GPS gagal terbaca di perangkat
  if (lat === 0 && lng === 0) {
    return false;
  }
  return true;
}

export interface ServiceAreaCheckResult {
  valid: boolean;
  reason?: string;
}

export function isWithinServiceArea(
  lat: number,
  lng: number,
  bounds: ServiceAreaBounds = SERVICE_AREA_BOUNDS,
): ServiceAreaCheckResult {
  if (!isValidCoordinate(lat, lng)) {
    return {
      valid: false,
      reason: 'Koordinat GPS tidak valid',
    };
  }

  const inside =
    lat >= bounds.minLat &&
    lat <= bounds.maxLat &&
    lng >= bounds.minLng &&
    lng <= bounds.maxLng;

  if (!inside) {
    return {
      valid: false,
      reason: `Lokasi berada di luar batas wilayah layanan (${bounds.name})`,
    };
  }

  return { valid: true };
}

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export interface WorkerArrivalCheck {
  distanceMeters: number;
  withinThreshold: boolean;
  needsWarningFlag: boolean;
  warningMessage: string | null;
}

export function evaluateWorkerArrivalDistance(
  reportLat: number,
  reportLng: number,
  workerLat: number,
  workerLng: number,
  thresholdMeters: number = GPS_VERIFICATION_WARNING_METERS,
): WorkerArrivalCheck {
  if (!isValidCoordinate(reportLat, reportLng) || !isValidCoordinate(workerLat, workerLng)) {
    throw new Error('Koordinat laporan atau petugas tidak valid');
  }

  const distanceMeters = Math.round(haversineMeters(reportLat, reportLng, workerLat, workerLng) * 100) / 100;
  const withinThreshold = distanceMeters <= thresholdMeters;

  // FR-33: jarak > 100 m hanya memicu peringatan dan flag untuk koordinator, bukan auto-reject
  return {
    distanceMeters,
    withinThreshold,
    needsWarningFlag: !withinThreshold,
    warningMessage: withinThreshold
      ? null
      : `Jarak GPS petugas ${Math.round(distanceMeters)} m melebihi batas ${thresholdMeters} m; ditandai untuk dicek koordinator`,
  };
}
