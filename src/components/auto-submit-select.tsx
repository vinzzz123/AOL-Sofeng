'use client';

import type { SelectHTMLAttributes } from 'react';
import { Select } from '@/components/ui/select';
import { cn } from '@/lib/utils';

/** Select yang langsung mengirim form GET induknya saat diubah. Tanpa JavaScript, tombol "Terapkan" di <noscript> tetap bisa dipakai. */
export function AutoSubmitSelect({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <Select className={cn('h-11 text-[15px] font-medium', className)} onChange={(e) => e.currentTarget.form?.requestSubmit()} {...props} />;
}
