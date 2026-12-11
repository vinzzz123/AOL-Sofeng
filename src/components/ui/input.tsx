import type { InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn('h-12 w-full rounded-xl border border-[#c5cfc8] bg-white px-4 text-[15px] placeholder:text-muted/70 focus-visible:outline-2 focus-visible:outline-teal', className)}
      {...props}
    />
  );
}
