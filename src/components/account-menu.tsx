'use client';

import { ChevronDown, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { postJson } from '@/lib/api-client';
import { cn } from '@/lib/utils';

interface Props {
  label: string;
  items: { label: string; href: string }[];
  /** Kelas tambahan untuk tombol. */
  className?: string;
}

/** Tombol akun dengan pilihan menu dan Keluar. Keluar mengakhiri sesi lalu membawa ke halaman utama. */
export function AccountMenu({ label, items, className }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function logout() {
    setError(null);
    setBusy(true);
    const result = await postJson('/api/auth/logout', {});
    setBusy(false);
    // 404: endpoint belum dibuat backend; SUPABASE_NOT_CONFIGURED: mode pengembangan tanpa sesi nyata.
    if (!result.ok && result.error.status !== 404 && result.error.code !== 'SUPABASE_NOT_CONFIGURED') {
      setError(result.error.message);
      return;
    }
    setOpen(false);
    router.replace('/');
    router.refresh();
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={cn('inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-3.5 text-[15px] font-semibold text-forest hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal', className)}
      >
        <UserRound aria-hidden className="size-[18px] text-brand" />
        {label}
        <ChevronDown aria-hidden className="size-4" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-12 z-20 w-56 rounded-2xl border border-line bg-white p-2 text-ink shadow-lg">
          <p className="px-3 py-2 text-sm text-muted">
            Masuk sebagai
            <br />
            <strong className="text-forest">{label}</strong>
          </p>
          {items.map((item) => (
            <Link key={item.href} role="menuitem" href={item.href} onClick={() => setOpen(false)} className="flex min-h-11 items-center rounded-xl px-3 font-semibold text-forest hover:bg-soft">
              {item.label}
            </Link>
          ))}
          <button type="button" role="menuitem" onClick={logout} disabled={busy} className="flex min-h-11 w-full items-center rounded-xl px-3 text-left font-semibold text-danger-ink hover:bg-danger-soft disabled:opacity-60">
            {busy ? 'Keluar…' : 'Keluar'}
          </button>
          {error && (
            <p role="alert" className="px-3 py-2 text-sm font-medium text-danger-ink">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
