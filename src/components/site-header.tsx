// [C01 / W09-HP] Lihat docs/peta-desain-warga.md
'use client';

import { Menu, UserRound, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { AccountMenu } from '@/components/account-menu';
import { buttonVariants } from '@/components/ui/button';
import { postJson } from '@/lib/api-client';
import { roleHome } from '@/lib/redirect';
import type { HeaderAccount } from '@/lib/session';
import { cn } from '@/lib/utils';

const LOGIN_HREF = '/masuk';
const CREATE_HREF = '/lapor/baru';
const STAFF_PREFIXES = ['/tugas', '/antrian', '/kalender', '/kasus', '/petugas', '/koordinator'];

export interface SiteHeaderProps {
  /** Diisi setelah login (nomor HP sudah disamarkan). Tamu: kosongkan. */
  account?: HeaderAccount | null;
}

const link = (href: string, label: string) => ({ href, label });

export function SiteHeader({ account = null }: SiteHeaderProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const pathname = usePathname();
  const router = useRouter();
  // Halaman staf memakai header sendiri.
  if (STAFF_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return null;

  const isWarga = account?.role === 'warga';
  const isStaff = account !== null && !isWarga;
  const centerLinks = isWarga ? [link('/laporan-saya', 'Laporan Saya'), link('/laporan', 'Semua Laporan')] : [link('/laporan', 'Semua Laporan')];
  // Isi menu HP = isi navbar desktop (C01), ditambah Beranda staf bila perlu.
  const menuLinks = [...centerLinks, ...(isStaff && account ? [link(roleHome(account.role), `Beranda ${account.label}`)] : [])];
  const accountItems = isWarga ? [link('/laporan-saya', 'Laporan Saya')] : account ? [link(roleHome(account.role), `Beranda ${account.label}`)] : [];
  const active = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  async function logout() {
    setLogoutError(null);
    setBusy(true);
    const result = await postJson('/api/auth/logout', {});
    setBusy(false);
    // SUPABASE_NOT_CONFIGURED: mode pengembangan tanpa sesi nyata.
    if (!result.ok && result.error.code !== 'SUPABASE_NOT_CONFIGURED') {
      setLogoutError(result.error.message);
      return;
    }
    setOpen(false);
    router.replace('/');
    router.refresh();
  }

  return (
    <header className="relative border-b border-line bg-white text-ink">
      <div className="mx-auto grid h-14 max-w-[1200px] grid-cols-[1fr_auto] items-center gap-4 px-5 md:h-16 md:grid-cols-[1fr_auto_1fr] md:px-8">
        <Link href={isWarga ? '/laporan' : '/'} className="font-heading text-xl font-extrabold text-forest md:text-[22px]">
          LaporRW
        </Link>

        <nav aria-label="Menu utama" className="hidden items-center gap-1 md:flex">
          {centerLinks.map((l) => (
            <Link key={l.href} href={l.href} aria-current={active(l.href) ? 'page' : undefined} className={cn('flex h-11 items-center rounded-xl px-4 text-[15px] font-medium', active(l.href) ? 'bg-soft font-semibold text-forest' : 'text-ink hover:bg-soft')}>
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center justify-end gap-3 md:flex">
          {!isStaff && (
            <Link href={CREATE_HREF} className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'h-11 px-5 text-[15px]')}>
              Buat Laporan
            </Link>
          )}
          {account ? (
            <AccountMenu label={account.label} items={accountItems} />
          ) : (
            <Link href={LOGIN_HREF} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-11 border px-5 text-[15px] border-brand')}>
              Masuk
            </Link>
          )}
        </div>

        <button type="button" aria-label={open ? 'Tutup menu' : 'Buka menu'} aria-expanded={open} aria-controls="menu-mobile" onClick={() => setOpen((v) => !v)} className="-mr-2 flex size-11 items-center justify-center rounded-xl text-forest md:hidden">
          {open ? <X aria-hidden /> : <Menu aria-hidden />}
        </button>
      </div>

      <nav id="menu-mobile" aria-label="Menu utama" className={cn('absolute inset-x-0 top-full z-30 border-b border-line bg-white px-4 pb-4 pt-2 shadow-lg md:hidden', !open && 'hidden')}>
        {menuLinks.map((l) => (
          <Link key={l.href + l.label} href={l.href} onClick={() => setOpen(false)} aria-current={active(l.href) ? 'page' : undefined} className={cn('flex h-12 items-center rounded-xl px-3 text-base font-medium', active(l.href) ? 'bg-soft font-semibold text-forest' : 'text-ink')}>
            {l.label}
          </Link>
        ))}
        {!isStaff && (
          <Link href={CREATE_HREF} onClick={() => setOpen(false)} className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'mt-2 w-full')}>
            Buat Laporan
          </Link>
        )}
        {account ? (
          <>
            <p className="mt-2 flex h-12 items-center gap-2 border-t border-line px-3 text-[15px] font-semibold text-forest">
              <UserRound aria-hidden className="size-[18px] text-brand" />
              {account.label}
            </p>
            <button type="button" onClick={logout} disabled={busy} className="flex h-12 w-full items-center rounded-xl px-3 text-left text-base font-medium text-danger-ink disabled:opacity-60">
              {busy ? 'Keluar…' : 'Keluar'}
            </button>
            {logoutError && (
              <p role="alert" className="px-3 pb-2 text-sm font-medium text-danger-ink">
                {logoutError}
              </p>
            )}
          </>
        ) : (
          <Link href={LOGIN_HREF} onClick={() => setOpen(false)} className={cn(buttonVariants({ variant: 'outline', size: 'md' }), 'mt-2 w-full')}>
            Masuk
          </Link>
        )}
      </nav>
    </header>
  );
}
