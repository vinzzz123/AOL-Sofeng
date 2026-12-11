import Link from 'next/link';
import { cn } from '@/lib/utils';

const OPTIONS = [
  { id: 'daftar', label: 'Daftar', href: '/laporan' },
  { id: 'peta', label: 'Peta', href: '/peta' },
] as const;

/** Pindah antara tampilan daftar dan peta kasus; ada di kedua halaman agar mudah ditemukan. */
export function ViewSwitch({ active }: { active: 'daftar' | 'peta' }) {
  return (
    <nav aria-label="Tampilan kasus" className="inline-flex gap-1 rounded-[14px] bg-soft p-1">
      {OPTIONS.map((o) => (
        <Link
          key={o.id}
          href={o.href}
          aria-current={active === o.id ? 'page' : undefined}
          className={cn('flex h-10 items-center rounded-[10px] px-5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-teal', active === o.id ? 'bg-white text-forest shadow-sm' : 'text-ink hover:bg-white/60')}
        >
          {o.label}
        </Link>
      ))}
    </nav>
  );
}
