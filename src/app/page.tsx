import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';

export default function HomePage() {
  return (
    <main className="mx-auto max-w-3xl px-6 pb-20 pt-14 text-center md:pt-24">
      <p className="text-sm font-semibold text-brand">Pusat laporan kerusakan</p>
      <h1 className="mt-3 font-heading text-3xl font-bold leading-tight md:text-5xl">
        Lapor Bersama,
        <br />
        Perbaiki Bersama.
      </h1>
      <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed text-muted md:text-base">
        Saluran pelaporan, verifikasi, penjadwalan, dan pemantauan perbaikan fasilitas lingkungan RW
      </p>
      <div className="mt-8 flex flex-col justify-center gap-3 md:flex-row">
        <Link href="/masuk?lanjut=/lapor/baru" className={buttonVariants({ variant: 'primary', size: 'lg' })}>
          Buat Laporan
        </Link>
        <Link href="/laporan" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          Cari Laporan
        </Link>
      </div>
    </main>
  );
}
