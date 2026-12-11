'use client';

import { Camera } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { validateMedia } from '@/lib/media';

interface Props {
  label: string;
  onChange: (file: File) => void;
  error?: string;
  disabled?: boolean;
}

/** Ambil satu foto (kamera belakang di HP). Pemeriksaan di browser sama seperti form laporan. */
export function PhotoCapture({ label, onChange, error, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  // Bebaskan URL pratinjau saat komponen dilepas.
  useEffect(
    () => () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    },
    [],
  );

  function pick(picked: File) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const url = URL.createObjectURL(picked);
    previewRef.current = url;
    setPreview(url);
    onChange(picked);
  }

  return (
    <div>
      <span className="mb-1.5 block text-sm font-semibold text-forest">{label}</span>
      <button type="button" disabled={disabled} onClick={() => inputRef.current?.click()} className="flex h-40 w-full items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-[#9fb0a6] bg-white text-muted hover:bg-soft focus-visible:outline-2 focus-visible:outline-teal">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- pratinjau lokal dari blob
          <img src={preview} alt={`Pratinjau ${label}`} className="size-full object-cover" />
        ) : (
          <span className="flex items-center gap-2">
            <Camera aria-hidden className="size-5" /> Ambil foto
          </span>
        )}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-label={label}
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          e.target.value = '';
          if (!picked) return;
          const issue = validateMedia(picked);
          setProblem(issue);
          if (!issue) pick(picked);
        }}
      />
      {(problem || error) && (
        <p role="alert" className="mt-1.5 text-sm font-medium text-danger-ink">
          {problem ?? error}
        </p>
      )}
    </div>
  );
}
