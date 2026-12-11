// [W01] Lihat docs/peta-desain-warga.md
import { ArrowRight, MapPin, Search } from 'lucide-react';
import Link from 'next/link';
import { KasusCard } from '@/components/kasus-card';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { loadKasus } from '@/lib/kasus-data';
import { parseListQuery, sortRecent } from '@/lib/kasus-query';
import { cn } from '@/lib/utils';

export const dynamic = 'force-dynamic';

const STEPS = [
  { title: 'Warga melapor', body: 'Kirim foto, lokasi, dan deskripsi kerusakan.' },
  { title: 'Petugas memverifikasi', body: 'Petugas mengecek ke lokasi dan menilai prioritas.' },
  { title: 'Koordinator menjadwalkan', body: 'Perbaikan dijadwalkan dan petugas ditugaskan.' },
  { title: 'Perbaikan selesai', body: 'Pantau setiap perubahan status laporan Anda.' },
];

export default async function HomePage() {
  const { items } = await loadKasus(parseListQuery({}));
  const latest = sortRecent(items).slice(0, 4);

  return (
    <main>
      <section className="bg-soft">
        <div className="mx-auto grid max-w-[1200px] items-center gap-8 px-5 py-8 md:grid-cols-2 md:gap-14 md:px-8 md:py-[72px]">
          <div className="flex flex-col gap-3.5 md:gap-5">
            <p className="text-[13px] font-semibold tracking-wide text-brand-dark md:text-sm">Pusat laporan kerusakan</p>
            <h1 className="font-heading text-[32px] font-extrabold leading-[1.15] md:text-[52px] md:leading-[1.1]">Lapor Bersama, Perbaiki Bersama.</h1>
            <p className="max-w-[520px] text-[15px] leading-relaxed md:text-base">Saluran pelaporan, verifikasi, penjadwalan, dan pemantauan perbaikan fasilitas lingkungan RW</p>
            <div className="mt-1 flex flex-col gap-3 md:mt-2 md:flex-row">
              <Link href="/lapor/baru" className={buttonVariants({ variant: 'primary', size: 'md', className: 'text-base' })}>
                Buat Laporan
              </Link>
              <Link href="#cari" className={buttonVariants({ variant: 'outline', size: 'md', className: 'text-base' })}>
                Cari Laporan
              </Link>
            </div>
            <Link href="/peta" className="inline-flex min-h-11 w-fit items-center gap-1.5 text-[15px] font-semibold text-brand-dark underline">
              Lihat peta kasus <ArrowRight aria-hidden className="size-4" />
            </Link>
          </div>

          <div className="rounded-[20px] border border-line bg-white p-5 md:p-7">
            <h2 className="font-heading text-lg font-bold md:text-xl">Alur laporan</h2>
            <ol className="mt-4 flex flex-col gap-4 md:gap-5">
              {STEPS.map((s, i) => (
                <li key={s.title} className="flex items-start gap-3.5 md:gap-4">
                  <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white md:size-9 md:text-[15px]">
                    {i + 1}
                  </span>
                  <div>
                    <p className="text-[15px] font-semibold text-forest md:text-base">{s.title}</p>
                    <p className="text-sm leading-normal">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section id="cari" className="mx-auto max-w-[1200px] scroll-mt-4 px-4 py-8 md:px-8 md:py-16">
        <h2 className="font-heading text-2xl font-extrabold md:text-[28px]">Laporan terbaru</h2>
        <p className="mt-1.5 text-sm text-muted md:text-[15px]">Cari laporan dengan ID, atau lihat perkembangan terbaru di lingkungan Anda.</p>

        <form action="/laporan" method="get" role="search" className="mt-5 flex flex-col gap-2 md:mt-6 md:flex-row md:gap-3">
          <label htmlFor="q" className="sr-only">
            Cari berdasarkan ID laporan
          </label>
          <Input id="q" name="q" type="search" placeholder="Cari berdasarkan ID laporan, mis. KS-0012" maxLength={40} className="md:flex-1" />
          <button type="submit" className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'gap-2 text-base')}>
            <Search aria-hidden className="size-4" /> Cari
          </button>
        </form>

        {latest.length > 0 ? (
          <ul className="mt-5 grid gap-3 md:mt-6 md:grid-cols-2 md:gap-4">
            {latest.map((k) => (
              <li key={k.id}>
                <KasusCard kasus={k} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-6 rounded-2xl border border-line bg-white p-6 text-sm text-muted">Belum ada laporan.</p>
        )}

        <div className="mt-4 flex flex-wrap gap-x-6">
          <Link href="/laporan" className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-brand-dark underline">
            Lihat semua laporan <ArrowRight aria-hidden className="size-4" />
          </Link>
          <Link href="/peta" className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-brand-dark underline">
            <MapPin aria-hidden className="size-4" /> Lihat peta kasus
          </Link>
        </div>
      </section>

      <footer className="bg-forest px-5 py-6 text-sm text-[#dcebe5] md:px-8">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2">
          <span className="font-heading text-base font-extrabold text-white">LaporRW</span>
          <span>Saluran laporan kerusakan fasilitas lingkungan RW</span>
        </div>
      </footer>
    </main>
  );
}
