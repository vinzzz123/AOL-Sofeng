'use client';

import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  invalid?: boolean;
  describedById?: string;
}

/** Kotak kode satu digit per kolom. Mendukung ketik, hapus, panah, dan tempel (paste) kode penuh. */
export function OtpInput({ value, onChange, length = 6, invalid, describedById }: OtpInputProps) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? '');

  function focusAt(i: number) {
    refs.current[Math.min(Math.max(i, 0), length - 1)]?.focus();
  }

  function setDigits(next: string[]) {
    onChange(next.join('').slice(0, length));
  }

  function onInput(i: number, raw: string) {
    const clean = raw.replace(/\D/g, '');
    if (!clean) return;
    const next = [...digits];
    clean.split('').forEach((d, k) => {
      if (i + k < length) next[i + k] = d;
    });
    setDigits(next);
    focusAt(i + clean.length);
  }

  function onKeyDown(i: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace') {
      e.preventDefault();
      const next = [...digits];
      if (next[i]) next[i] = '';
      else if (i > 0) {
        next[i - 1] = '';
        focusAt(i - 1);
      }
      setDigits(next);
    } else if (e.key === 'ArrowLeft') focusAt(i - 1);
    else if (e.key === 'ArrowRight') focusAt(i + 1);
  }

  function onPaste(e: ClipboardEvent<HTMLInputElement>) {
    const clean = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!clean) return;
    e.preventDefault();
    onChange(clean);
    focusAt(clean.length);
  }

  return (
    <div role="group" aria-label="Kode OTP 6 digit" className="flex gap-2">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={length}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid}
          aria-describedby={describedById}
          onChange={(e) => onInput(i, e.target.value)}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={onPaste}
          onFocus={(e) => e.target.select()}
          className={cn('h-13 w-full min-w-0 rounded-xl border-2 bg-white text-center text-xl font-semibold text-forest focus-visible:outline-2 focus-visible:outline-teal', invalid ? 'border-danger' : 'border-line')}
        />
      ))}
    </div>
  );
}
