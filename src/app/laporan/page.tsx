import type { Metadata } from 'next';
import { KasusCard } from '@/components/kasus-card';
import { KasusFilter } from '@/components/kasus-filter';
import { Pagination } from '@/components/pagination';
import { Card } from '@/components/ui/card';
import { loadKasus } from '@/lib/kasus-data';
import { isReportIdQuery, matchesId, paginate, parseListQuery, sortRecent } from '@/lib/kasus-query';

export const metadata: Metadata = { title: 'Semua Laporan - LaporRW' };
export const dynamic = 'force-dynamic';

export default async function LaporanListPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = parseListQuery(await searchParams);
  const { items, source } = await loadKasus(query);
  const visible = sortRecent(items.filter((k) => matchesId(k, query.q)));
  const result = paginate(visible, query.page);

  const hrefFor = (page: number) => {
    const params = new URLSearchParams();
    for (const key of ['q', 'status', 'damageType', 'priority'] as const) if (query[key]) params.set(key, query[key]);
    params.set('page', String(page));
    return `/laporan?${params.toString()}`;
  };

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 md:px-12 md:py-10">
      <h1 className="font-heading text-2xl font-bold md:text-3xl">Semua Laporan</h1>
      <p className="mt-1 text-sm text-muted">Diurutkan dari yang paling baru. Setiap kasus menggabungkan laporan warga yang sama.</p>

      <div className="mt-6">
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
        <Card className="mt-8 text-center">
          <h2 className="font-heading text-lg font-semibold">Tidak ada laporan yang cocok</h2>
          <p className="mt-1 text-sm text-muted">Ubah atau atur ulang filter untuk melihat laporan lain.</p>
        </Card>
      ) : (
        <>
          <p className="mt-6 text-sm text-muted">{result.total} kasus</p>
          <ul className="mt-3 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
