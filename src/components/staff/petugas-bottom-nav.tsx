// [P00] Menu bawah petugas, hanya di HP (desktop memakai menu di header).
'use client';

import { ClipboardList, House } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const ITEMS = [
  { label: 'Beranda', href: '/petugas', Icon: House },
  { label: 'Tugas', href: '/tugas', Icon: ClipboardList },
];

export function PetugasBottomNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Menu bawah petugas" className="fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-2 border-t border-line bg-white md:hidden">
      {ITEMS.map(({ label, href, Icon }) => {
        const on = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={cn('flex flex-col items-center justify-center gap-0.5 text-xs font-semibold', on ? 'text-brand' : 'text-muted')}>
            <Icon aria-hidden className="size-5" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
