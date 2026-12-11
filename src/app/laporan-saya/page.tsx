import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { MyLaporanList } from '@/components/my-laporan-list';
import { Card } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';
import { RATE_LIMITS } from '@/config/constants';
import { DEV_MY_LAPORAN } from '@/lib/dev-fixtures';
import { remainingReportsToday, sortMyRecent } from '@/lib/my-laporan';
import { loadMyLaporan } from '@/lib/my-laporan-data';
import { getSessionState } from '@/lib/session';

export const metadata: Metadata = { title: 'Laporan Saya - LaporRW' };
export const dynamic = 'force-dynamic';

export default async function LaporanSayaPage() {
  const session = await getSessionState();
  if (session.status === 'anonymous') redirect('/masuk?lanjut=/laporan-saya');

  const demo = session.status === 'unconfigured';
  const items = sortMyRecent(session.status === 'user' ? await loadMyLaporan(session.userId) : DEV_MY_LAPORAN);

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 md:px-12 md:py-10">
      <h1 className="font-heading text-2xl font-bold md:text-3xl">Laporan Saya</h1>
      <p className="mt-1 text-sm text-muted">
        Sisa laporan hari ini: {remainingReportsToday(items)} dari {RATE_LIMITS.reportsPerPhonePerDay}. Laporan yang sama dengan kasus lain digabung otomatis.
      </p>

      {demo && (
        <p role="status" className="mt-6 rounded-xl bg-progress-soft px-4 py-3 text-sm text-progress-ink">
          Menampilkan data contoh karena Supabase belum dikonfigurasi.
        </p>
      )}

      <div className="mt-6">
        {items.length === 0 ? (
          <Card className="text-center">
            <h2 className="font-heading text-lg font-semibold">Belum ada laporan</h2>
            <p className="mb-4 mt-1 text-sm text-muted">Laporan yang Anda kirim akan muncul di sini beserta statusnya.</p>
            <Link href="/lapor/baru" className={buttonVariants({ variant: 'primary' })}>
              Buat Laporan
            </Link>
          </Card>
        ) : (
          <MyLaporanList items={items} />
        )}
      </div>
    </main>
  );
}
