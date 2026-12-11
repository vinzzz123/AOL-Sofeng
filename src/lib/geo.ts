import { SERVICE_AREA_BOUNDS, type ServiceAreaBounds } from '@/config/constants';

export const isInsideServiceArea = (lat: number, lng: number, b: ServiceAreaBounds = SERVICE_AREA_BOUNDS): boolean =>
  lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng;

export const serviceAreaCenter = (b: ServiceAreaBounds = SERVICE_AREA_BOUNDS) => ({
  lat: (b.minLat + b.maxLat) / 2,
  lng: (b.minLng + b.maxLng) / 2,
});
