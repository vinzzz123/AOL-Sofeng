'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';
import type { LatLng } from '@/components/report/location-map';
import { Button } from '@/components/ui/button';

const LocationMap = dynamic(() => import('@/components/report/location-map'), {
  ssr: false,
  loading: () => <div className="h-[260px] animate-pulse rounded-2xl bg-[#dce8e1] md:h-[300px]" />,
});

interface Props {
  value: LatLng | null;
  onChange: (v: LatLng) => void;
  error?: string;
}

export function LocationPicker({ value, onChange, error }: Props) {
  const [token, setToken] = useState(0);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  function useMyLocation() {
    setGpsMessage(null);
    if (!navigator.geolocation) {
      setGpsMessage('Peramban ini tidak mendukung lokasi. Ketuk peta untuk menaruh pin.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onChange({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setToken((t) => t + 1);
      },
      (err) => {
        setLocating(false);
        setGpsMessage(err.code === err.PERMISSION_DENIED ? 'Izin lokasi ditolak. Ketuk peta untuk menaruh pin.' : 'Lokasi tidak dapat ditemukan. Ketuk peta untuk menaruh pin.');
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  return (
    <div>
      <span className="mb-1.5 block text-sm font-medium">Titik di peta</span>
      <LocationMap value={value} onChange={onChange} recenterToken={token} />
      <p className="mt-2 text-sm text-muted">
        {value ? `Pin di ${value.lat.toFixed(5)}, ${value.lng.toFixed(5)}. Geser pin atau ketuk peta untuk memindahkan.` : 'Ketuk peta untuk menaruh pin, atau gunakan lokasi Anda.'}
      </p>
      <Button type="button" variant="outline" size="sm" className="mt-3" onClick={useMyLocation} disabled={locating}>
        {locating ? 'Mencari lokasi…' : 'Gunakan lokasi saya'}
      </Button>
      {(gpsMessage || error) && (
        <p role="alert" className="mt-2 text-sm font-medium text-danger-ink">
          {error ?? gpsMessage}
        </p>
      )}
    </div>
  );
}
