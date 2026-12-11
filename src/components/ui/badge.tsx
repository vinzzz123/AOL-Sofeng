import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export const badgeVariants = cva('inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold', {
  variants: {
    tone: {
      info: 'bg-info-soft text-info-ink',
      progress: 'bg-progress-soft text-progress-ink',
      done: 'bg-done-soft text-done-ink',
      danger: 'bg-danger-soft text-danger-ink',
      neutral: 'bg-[#ECEFEC] text-[#3B4A43]',
    },
  },
  defaultVariants: { tone: 'neutral' },
});

export function Badge({ className, tone, ...props }: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
