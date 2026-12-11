import Link from 'next/link';
import { cn } from '@/lib/utils';

interface PaginationProps {
  page: number;
  totalPages: number;
  hrefFor: (page: number) => string;
}

const box = 'inline-flex h-11 min-w-11 items-center justify-center rounded-xl border border-line bg-white px-3 text-sm font-semibold text-forest';

/** Halaman bernomor: Sebelumnya, 1 2 3, Berikutnya. Nomor di HP tetap muat karena daftar dipendekkan. */
export function Pagination({ page, totalPages, hrefFor }: PaginationProps) {
  if (totalPages <= 1) return null;
  const numbers = Array.from({ length: totalPages }, (_, i) => i + 1).filter((n) => totalPages <= 7 || n === 1 || n === totalPages || Math.abs(n - page) <= 1);
  const edge = (target: number, label: string, disabled: boolean) =>
    disabled ? (
      <span aria-disabled="true" className={cn(box, 'pointer-events-none text-muted')}>
        {label}
      </span>
    ) : (
      <Link href={hrefFor(target)} className={cn(box, 'hover:bg-soft')}>
        {label}
      </Link>
    );
  return (
    <nav aria-label="Halaman" className="mt-8 flex flex-wrap items-center justify-center gap-2">
      {edge(page - 1, '‹ Sebelumnya', page <= 1)}
      {numbers.map((n, i) => (
        <span key={n} className="contents">
          {i > 0 && n - numbers[i - 1]! > 1 && <span aria-hidden className="px-1 text-muted">…</span>}
          {n === page ? (
            <span aria-current="page" className={cn(box, 'border-brand bg-brand text-white')}>
              {n}
            </span>
          ) : (
            <Link href={hrefFor(n)} aria-label={`Halaman ${n}`} className={cn(box, 'hover:bg-soft')}>
              {n}
            </Link>
          )}
        </span>
      ))}
      {edge(page + 1, 'Berikutnya ›', page >= totalPages)}
    </nav>
  );
}
