'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { postJson } from '@/lib/api-client';
import { cn } from '@/lib/utils';

/** Tombol Keluar: mengakhiri sesi lalu kembali ke halaman utama (logika sama dengan AccountMenu). */
export function LogoutButton({ className }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    router.replace('/');
    router.refresh();
  }

  return (
    <span className="relative inline-flex">
      <button
        type="button"
        onClick={logout}
        disabled={busy}
        className={cn('flex h-11 items-center rounded-xl border border-line bg-white px-3.5 text-[15px] font-semibold text-danger-ink hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal disabled:opacity-60', className)}
      >
        {busy ? 'Keluar…' : 'Keluar'}
      </button>
      {error && (
        <span role="alert" className="absolute right-0 top-12 z-20 w-56 rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-danger-ink shadow">
          {error}
        </span>
      )}
    </span>
  );
}
