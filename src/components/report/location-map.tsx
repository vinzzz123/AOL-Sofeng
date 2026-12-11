'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect } from 'react';
import { MapContainer, Marker, Rectangle, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { SERVICE_AREA_BOUNDS } from '@/config/constants';
import { serviceAreaCenter } from '@/lib/geo';

export interface LatLng {
  lat: number;
  lng: number;
}

// Ikon dibuat dengan CSS agar tidak bergantung pada berkas gambar bawaan Leaflet yang sering rusak di bundler.
const pinIcon = L.divIcon({
  className: '',
  html: '<div style="width:24px;height:24px;border-radius:50%;background:#dc5555;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.45)"></div>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

const areaBounds = L.latLngBounds([SERVICE_AREA_BOUNDS.minLat, SERVICE_AREA_BOUNDS.minLng], [SERVICE_AREA_BOUNDS.maxLat, SERVICE_AREA_BOUNDS.maxLng]);

function ClickToPlace({ onChange }: { onChange: (v: LatLng) => void }) {
  useMapEvents({ click: (e) => onChange({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

/** Memusatkan peta hanya saat `token` berubah (mis. setelah tombol "Gunakan lokasi saya"), bukan setiap pin digeser. */
function Recenter({ value, token }: { value: LatLng | null; token: number }) {
  const map = useMap();
  useEffect(() => {
    if (token > 0 && value) map.setView([value.lat, value.lng], Math.max(map.getZoom(), 17));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hanya bereaksi pada token
  }, [token]);
  return null;
}

interface Props {
  value: LatLng | null;
  onChange: (v: LatLng) => void;
  recenterToken: number;
}

export default function LocationMap({ value, onChange, recenterToken }: Props) {
  const center = value ?? serviceAreaCenter();
  return (
    <MapContainer center={[center.lat, center.lng]} zoom={16} scrollWheelZoom className="h-[260px] w-full rounded-2xl md:h-[300px]" aria-label="Peta lokasi kerusakan">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Rectangle bounds={areaBounds} pathOptions={{ color: '#247c68', weight: 2, dashArray: '6 6', fillOpacity: 0.04 }} />
      <ClickToPlace onChange={onChange} />
      <Recenter value={value} token={recenterToken} />
      {value && (
        <Marker
          position={[value.lat, value.lng]}
          icon={pinIcon}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const p = (e.target as L.Marker).getLatLng();
              onChange({ lat: p.lat, lng: p.lng });
            },
          }}
        />
      )}
    </MapContainer>
  );
}
