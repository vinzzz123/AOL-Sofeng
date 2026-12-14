'use client';

import { Camera, Film, ImageIcon, X } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { UPLOAD_LIMITS } from '@/config/constants';
import { mediaKind, readVideoMeta, validateCount, validateMedia, type MediaKind } from '@/lib/media';

export interface MediaItem {
  id: string;
  file: File;
  kind: MediaKind;
  /** Foto: berkasnya sendiri. Video: satu frame JPEG hasil ambil gambar di browser. */
  previewUrl: string | null;
  /** Hanya untuk video: gambar yang ikut diunggah sebagai foto bila masih ada slot. */
  frame: Blob | null;
}

interface Props {
  items: MediaItem[];
  onChange: (items: MediaItem[]) => void;
  error?: string;
  disabled?: boolean;
}

const ACCEPT = [...UPLOAD_LIMITS.allowedImageMimes, ...UPLOAD_LIMITS.allowedVideoMimes].join(',');

export function MediaPicker({ items, onChange, error, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  // Bebaskan URL pratinjau saat komponen dilepas.
  useEffect(() => () => itemsRef.current.forEach((i) => i.previewUrl && URL.revokeObjectURL(i.previewUrl)), []);

  async function onPick(e: ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = '';
    setMessage(null);
    const countError = validateCount(items.length, picked.length);
    if (countError) return setMessage(countError);

    const next: MediaItem[] = [];
    for (const file of picked) {
      const kind = mediaKind(file.type);
      let duration: number | null = null;
      let previewUrl: string | null = null;
      let frame: Blob | null = null;
      if (kind === 'video') {
        try {
          const meta = await readVideoMeta(file);
          duration = meta.durationSeconds;
          frame = meta.frame;
          previewUrl = frame ? URL.createObjectURL(frame) : null;
        } catch {
          return setMessage(`${file.name}: video tidak dapat dibaca.`);
        }
      }
      const problem = validateMedia(file, duration);
      if (problem || !kind) {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        return setMessage(`${file.name}: ${problem ?? 'format tidak didukung.'}`);
      }
      if (kind === 'photo') previewUrl = URL.createObjectURL(file);
      next.push({ id: `${file.name}-${file.size}-${file.lastModified}`, file, kind, previewUrl, frame });
    }
    onChange([...items, ...next]);
  }

  function remove(id: string) {
    const gone = items.find((i) => i.id === id);
    if (gone?.previewUrl) URL.revokeObjectURL(gone.previewUrl);
    onChange(items.filter((i) => i.id !== id));
  }

  return (
    <div>
      <p className="text-sm text-muted">Tambahkan foto atau video kerusakan agar petugas mudah memverifikasi ({UPLOAD_LIMITS.minFiles}-{UPLOAD_LIMITS.maxFiles} berkas).</p>
      {items.length < UPLOAD_LIMITS.maxFiles && (
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" onClick={() => cameraRef.current?.click()} disabled={disabled} className="inline-flex h-12 min-w-[150px] flex-1 items-center justify-center gap-2 rounded-xl border-2 border-brand bg-white text-[15px] font-semibold text-brand-dark hover:bg-soft disabled:opacity-50">
            <Camera aria-hidden className="size-[18px]" /> Ambil foto
          </button>
          <button type="button" onClick={() => inputRef.current?.click()} disabled={disabled} className="inline-flex h-12 min-w-[150px] flex-1 items-center justify-center gap-2 rounded-xl border-2 border-brand bg-white text-[15px] font-semibold text-brand-dark hover:bg-soft disabled:opacity-50">
            <ImageIcon aria-hidden className="size-[18px]" /> Pilih dari galeri
          </button>
        </div>
      )}
      <ul className="mt-3 grid grid-cols-4 gap-2.5">
        {items.map((item) => (
          <li key={item.id} className="relative aspect-square overflow-hidden rounded-xl border-2 border-brand bg-[#dce8e1]">
            {item.previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- pratinjau lokal dari blob
              <img src={item.previewUrl} alt={`Pratinjau ${item.file.name}`} className="size-full object-cover" />
            ) : (
              <Film aria-hidden className="m-auto size-full p-8 text-muted" />
            )}
            {item.kind === 'video' && <span className="absolute bottom-1.5 left-1.5 rounded bg-forest/80 px-1.5 text-xs font-semibold text-white">Video</span>}
            <button type="button" aria-label={`Hapus ${item.file.name}`} onClick={() => remove(item.id)} disabled={disabled} className="absolute right-1 top-1 flex size-8 items-center justify-center rounded-full bg-white/90 text-forest">
              <X aria-hidden className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <input ref={inputRef} type="file" accept={ACCEPT} multiple className="sr-only" tabIndex={-1} aria-label="Pilih foto atau video dari galeri" onChange={onPick} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label="Ambil foto dengan kamera" onChange={onPick} />
      <p className="mt-2 text-sm text-muted">JPG, PNG, WebP maks 5 MB. Video MP4 maks 30 detik, 50 MB.</p>
      {(message || error) && (
        <p role="alert" className="mt-1.5 text-sm font-medium text-danger-ink">
          {message ?? error}
        </p>
      )}
    </div>
  );
}
