import type { SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn('h-12 w-full rounded-xl border border-[#c5cfc8] bg-white px-3 text-[15px] focus-visible:outline-2 focus-visible:outline-teal', className)}
      {...props}
    />
  );
}
