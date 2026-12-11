// [W04] Lihat docs/peta-desain-warga.md
import type { Metadata } from 'next';
import Link from 'next/link';
import { KasusCard } from '@/components/kasus-card';
import { ViewSwitch } from '@/components/kasus/view-switch';
import { KasusFilter } from '@/components/kasus-filter';
import { Pagination } from '@/components/pagination';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { loadKasus } from '@/lib/kasus-data';
import { isReportIdQuery, matchesId, paginate, parseListQuery, sortRecent } from '@/lib/kasus-query';

export const metadata: Metadata = { title: 'Semua Laporan - LaporRW' };
export const dynamic = 'force-dynamic';

export default async function LaporanListPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = parseListQuery(await searchParams);
  const { items, source } = await loadKasus(query);
  const visible = sortRecent(items.filter((k) => matchesId(k, query.q)), query.sort);
  const result = paginate(visible, query.page);

  const hrefFor = (page: number) => {
    const params = new URLSearchParams();
    for (const key of ['q', 'status', 'damageType', 'priority'] as const) if (query[key]) params.set(key, query[key]);
    if (query.sort !== 'baru') params.set('sort', query.sort);
    params.set('page', String(page));
    return `/laporan?${params.toString()}`;
  };

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-6 md:px-8 md:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-[26px] font-extrabold md:text-[32px]">Semua Laporan</h1>
          <p className="mt-1 text-sm text-muted md:text-[15px]">Setiap kasus menggabungkan laporan warga yang sama.</p>
        </div>
        <ViewSwitch active="daftar" />
      </div>

      <div className="mt-5">
        <KasusFilter query={query} />
      </div>

      {source === 'contoh' && (
        <p role="status" className="mt-6 rounded-xl bg-progress-soft px-4 py-3 text-sm text-progress-ink">
          Menampilkan data contoh karena Supabase belum dikonfigurasi.
        </p>
      )}
      {isReportIdQuery(query.q) && (
        <p role="status" className="mt-6 rounded-xl bg-info-soft px-4 py-3 text-sm text-info-ink">
          Pencarian dengan ID laporan (LP-) belum tersedia. Cari dengan ID kasus (KS-) atau gunakan filter.
        </p>
      )}

      {result.items.length === 0 ? (
        // [W12] Hasil pencarian kosong
        <Card className="mt-8 px-6 py-10 text-center">
          <h2 className="font-heading text-lg font-bold text-forest md:text-xl">Tidak ada laporan yang cocok</h2>
          <p className="mb-4 mt-1 text-sm text-muted">Coba kata kunci lain atau longgarkan filter yang dipilih.</p>
          <Link href="/laporan" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Hapus semua filter
          </Link>
        </Card>
      ) : (
        <>
          <p className="mt-6 text-sm text-muted">{result.total} kasus</p>
          <ul className="mt-3 grid gap-3 md:grid-cols-2 md:gap-4">
            {result.items.map((k) => (
              <li key={k.id}>
                <KasusCard kasus={k} />
              </li>
            ))}
          </ul>
          <Pagination page={result.page} totalPages={result.totalPages} hrefFor={hrefFor} />
        </>
      )}
    </main>
  );
}
