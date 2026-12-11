'use client';

import { Menu, X } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const LOGIN_HREF = '/masuk';
const CREATE_HREF = '/masuk?lanjut=/lapor/baru';
const NAV_LINKS = [
  { label: 'Beranda', href: '/' },
  { label: 'Semua Laporan', href: '/laporan' },
];

export interface SiteHeaderProps {
  /** Diisi setelah warga login; nomor HP sudah disamarkan. Tamu: kosongkan. */
  account?: { phoneMasked: string } | null;
}

const ACCOUNT_HREF = '/laporan-saya';

export function SiteHeader({ account = null }: SiteHeaderProps) {
  const [open, setOpen] = useState(false);
  return (
    <header className="bg-forest text-white">
      <div className="mx-auto flex h-[60px] max-w-7xl items-center justify-between px-5 md:h-[72px] md:px-12">
        <Link href="/" className="font-heading text-xl font-bold md:text-2xl">
          LaporRW
        </Link>
        <div className="hidden items-center gap-3 md:flex">
          {account ? (
            <Link href={ACCOUNT_HREF} className={buttonVariants({ variant: 'outlineOnDark' })}>
              {account.phoneMasked}
            </Link>
          ) : (
            <Link href={LOGIN_HREF} className={buttonVariants({ variant: 'outlineOnDark' })}>
              Masuk
            </Link>
          )}
          <Link href={CREATE_HREF} className={buttonVariants({ variant: 'onDark' })}>
            Buat Laporan
          </Link>
        </div>
        <button
          type="button"
          aria-label={open ? 'Tutup menu' : 'Buka menu'}
          aria-expanded={open}
          aria-controls="menu-mobile"
          onClick={() => setOpen((v) => !v)}
          className="-mr-2 flex size-12 items-center justify-center md:hidden"
        >
          {open ? <X aria-hidden /> : <Menu aria-hidden />}
        </button>
      </div>
      <nav id="menu-mobile" aria-label="Menu utama" className={cn('bg-white px-5 pb-6 pt-2 md:hidden', !open && 'hidden')}>
        {[...NAV_LINKS, ...(account ? [{ label: 'Laporan Saya', href: ACCOUNT_HREF }] : [])].map(({ label, href }) => (
          <Link key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-[52px] items-center border-b border-line font-semibold text-forest">
            {label}
          </Link>
        ))}
        <div className="mt-5 flex flex-col gap-3">
          {!account && (
            <Link href={LOGIN_HREF} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
              Masuk
            </Link>
          )}
          <Link href={CREATE_HREF} className={buttonVariants({ variant: 'primary', size: 'lg' })}>
            Buat Laporan
          </Link>
        </div>
      </nav>
    </header>
  );
}
