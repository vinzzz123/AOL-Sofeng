'use client';

import type { InputHTMLAttributes } from 'react';
import { digitsOnly, formatRupiahDigits } from '@/lib/rupiah';
import { cn } from '@/lib/utils';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  /** Nilai mentah berupa angka saja, mis. "1500000". Tampilan memakai titik ribuan: 1.500.000. */
  value: string | undefined;
  onChange: (digits: string) => void;
}

export function RupiahInput({ value, onChange, className, ...props }: Props) {
  return (
    <div className="relative">
      <span aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[15px] text-muted">
        Rp
      </span>
      <input
        {...props}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={formatRupiahDigits(value ?? '')}
        onChange={(e) => onChange(digitsOnly(e.target.value))}
        className={cn('h-12 w-full rounded-xl border border-[#c5cfc8] bg-white pl-11 pr-4 text-[15px] focus-visible:outline-2 focus-visible:outline-teal', className)}
      />
    </div>
  );
}
