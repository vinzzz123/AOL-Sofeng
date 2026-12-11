// [P00] Header petugas: logo + label Petugas, menu Beranda / Tugas Saya di desktop, tombol Keluar. Menu HP ada di petugas-bottom-nav.tsx
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogoutButton } from '@/components/staff/logout-button';
import { cn } from '@/lib/utils';

const LINKS = [
  { label: 'Beranda', href: '/petugas' },
  { label: 'Tugas Saya', href: '/tugas' },
];

export function PetugasHeader({ displayName }: { displayName: string }) {
  const pathname = usePathname();
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-4 px-4 md:h-16 md:px-8">
        <Link href="/petugas" className="flex items-center gap-2.5" title={displayName}>
          <span className="font-heading text-xl font-extrabold text-forest">LaporRW</span>
          <span className="inline-flex h-6 items-center rounded-full bg-soft px-2.5 text-[13px] font-semibold text-forest">Petugas</span>
        </Link>
        <nav aria-label="Menu petugas" className="flex items-center gap-2">
          <div className="hidden items-center gap-2 md:flex">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active(l.href) ? 'page' : undefined}
                className={cn('flex h-11 items-center rounded-xl px-4 text-[15px] font-semibold', active(l.href) ? 'bg-soft text-forest' : 'text-ink hover:bg-soft')}
              >
                {l.label}
              </Link>
            ))}
          </div>
          <LogoutButton className="md:ml-2" />
        </nav>
      </div>
    </header>
  );
}
