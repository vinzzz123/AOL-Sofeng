// [C06] Lihat docs/peta-desain-warga.md
'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapContainer, Marker, Popup, Rectangle, TileLayer } from 'react-leaflet';
import { SERVICE_AREA_BOUNDS } from '@/config/constants';
import type { PriorityLabel } from '@/domain/types';
import { serviceAreaCenter } from '@/lib/geo';

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  priority: PriorityLabel;
  title: string;
}

export const PRIORITY_COLORS: Record<PriorityLabel, string> = { P1: '#dc5555', P2: '#e99a35', P3: '#3984c6', P4: '#6b7c74' };

const iconFor = (priority: PriorityLabel) =>
  L.divIcon({
    className: '',
    html: `<div style="width:22px;height:22px;border-radius:50%;background:${PRIORITY_COLORS[priority]};border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });

const areaBounds = L.latLngBounds([SERVICE_AREA_BOUNDS.minLat, SERVICE_AREA_BOUNDS.minLng], [SERVICE_AREA_BOUNDS.maxLat, SERVICE_AREA_BOUNDS.maxLng]);

interface Props {
  points: MapPoint[];
  className?: string;
  /** Jika true, pin punya popup berisi tautan ke detail kasus. */
  linkToDetail?: boolean;
}

export default function CaseMap({ points, className, linkToDetail = false }: Props) {
  const single = points.length === 1 ? points[0] : undefined;
  const center = single ?? serviceAreaCenter();
  const fit = points.length > 1 ? L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])) : null;
  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={single ? 17 : 15}
      bounds={fit ?? undefined}
      boundsOptions={{ padding: [40, 40] }}
      scrollWheelZoom={!single}
      className={className ?? 'h-[320px] w-full rounded-2xl'}
      aria-label="Peta lokasi kasus"
    >
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Rectangle bounds={areaBounds} pathOptions={{ color: '#247c68', weight: 2, dashArray: '6 6', fillOpacity: 0.03 }} />
      {points.map((p) => (
        <Marker key={p.id} position={[p.lat, p.lng]} icon={iconFor(p.priority)} title={`${p.id} - ${p.title}`}>
          {linkToDetail && (
            <Popup>
              <a href={`/laporan/${p.id}`} className="font-semibold">
                {p.id}
              </a>
              <br />
              {p.title}
            </Popup>
          )}
        </Marker>
      ))}
    </MapContainer>
  );
}
