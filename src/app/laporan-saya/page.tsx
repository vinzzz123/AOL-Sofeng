// [W08] Lihat docs/peta-desain-warga.md
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { MyLaporanList } from '@/components/my-laporan-list';
import { Card } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';
import { RATE_LIMITS } from '@/config/constants';
import { DEV_MY_LAPORAN } from '@/lib/dev-fixtures';
import { MY_STATUS_GROUPS, filterMyByGroup, parseMyGroup, remainingReportsToday, sortMyRecent } from '@/lib/my-laporan';
import { loadMyLaporan } from '@/lib/my-laporan-data';
import { getSessionState } from '@/lib/session';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Laporan Saya - LaporRW' };
export const dynamic = 'force-dynamic';

export default async function LaporanSayaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).status;
  const group = parseMyGroup(Array.isArray(raw) ? raw[0] : raw);
  const session = await getSessionState();
  if (session.status === 'anonymous') redirect('/masuk?lanjut=/laporan-saya');

  const demo = session.status === 'unconfigured';
  const all = sortMyRecent(session.status === 'user' ? await loadMyLaporan(session.userId) : DEV_MY_LAPORAN);
  const items = filterMyByGroup(all, group);

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-6 md:px-8 md:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-[26px] font-extrabold md:text-[32px]">Laporan Saya</h1>
          <p className="mt-1 text-sm text-muted md:text-[15px]">
            Sisa laporan hari ini: {remainingReportsToday(all)} dari {RATE_LIMITS.reportsPerPhonePerDay}. Laporan yang sama dengan kasus lain digabung otomatis.
          </p>
        </div>
        <Link href="/lapor/baru" className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'hidden h-11 px-5 text-[15px] md:inline-flex')}>
          Buat Laporan
        </Link>
      </div>

      {demo && (
        <p role="status" className="mt-6 rounded-xl bg-progress-soft px-4 py-3 text-sm text-progress-ink">
          Menampilkan data contoh karena Supabase belum dikonfigurasi.
        </p>
      )}

      <nav aria-label="Filter status" className="mt-5 flex flex-wrap gap-2">
        {MY_STATUS_GROUPS.map((g) => (
          <Link
            key={g.id}
            href={g.id === 'semua' ? '/laporan-saya' : `/laporan-saya?status=${g.id}`}
            aria-current={group === g.id ? 'page' : undefined}
            className={cn('inline-flex h-10 items-center rounded-full border px-4 text-[13px] font-semibold md:text-sm', group === g.id ? 'border-brand bg-brand text-white' : 'border-[#c5cfc8] bg-white text-forest hover:bg-soft')}
          >
            {g.label}
          </Link>
        ))}
      </nav>

      <div className="mt-5">
        {items.length === 0 ? (
          // [W11] Laporan Saya kosong
          <Card className="px-6 py-10 text-center">
            <h2 className="font-heading text-lg font-bold text-forest md:text-xl">{all.length === 0 ? 'Belum ada laporan' : 'Tidak ada laporan dengan status ini'}</h2>
            <p className="mb-4 mt-1 text-sm text-muted">{all.length === 0 ? 'Laporan yang Anda kirim akan muncul di sini beserta status perbaikannya.' : 'Pilih status lain untuk melihat laporan Anda.'}</p>
            {all.length === 0 && (
              <Link href="/lapor/baru" className={buttonVariants({ variant: 'primary', size: 'lg' })}>
                Buat laporan pertama
              </Link>
            )}
          </Card>
        ) : (
          <MyLaporanList items={items} />
        )}
      </div>
    </main>
  );
}
