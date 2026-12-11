import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface PaginationProps {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
}

export function Pagination({ page, totalPages, hrefFor }: PaginationProps) {
  if (totalPages <= 1) return null;
  const link = (target: number, label: string, disabled: boolean) =>
    disabled ? (
      <span aria-disabled="true" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'pointer-events-none opacity-40')}>
        {label}
      </span>
    ) : (
      <Link href={hrefFor(target)} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
        {label}
      </Link>
    );
  return (
    <nav aria-label="Halaman" className="mt-8 flex items-center justify-center gap-4">
      {link(page - 1, 'Sebelumnya', page <= 1)}
      <span className="text-sm text-muted">
        Halaman {page} dari {totalPages}
      </span>
      {link(page + 1, 'Berikutnya', page >= totalPages)}
    </nav>
  );
}
