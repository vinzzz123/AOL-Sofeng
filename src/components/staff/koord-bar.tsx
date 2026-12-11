// [K00] Bar tipis koordinator. Koordinator tidak memakai navbar: pindah halaman lewat kartu di Beranda (K01) dan tombol kembali.
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { LogoutButton } from '@/components/staff/logout-button';

interface Props {
  /** Tujuan tombol kembali. Tanpa ini bar menampilkan logo LaporRW dan label Koordinator. */
  back?: string;
  backLabel?: string;
  /** Tampilkan tombol Keluar di kanan (hanya di Beranda Koordinator). */
  keluar?: boolean;
}

export function KoordBar({ back, backLabel = 'Beranda', keluar = false }: Props) {
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-3 px-4 md:h-16 md:px-8">
        {back ? (
          <Link href={back} className="-ml-1 inline-flex h-11 items-center gap-1.5 text-[15px] font-semibold text-brand">
            <ArrowLeft aria-hidden className="size-4" /> {backLabel}
          </Link>
        ) : (
          <div className="flex items-center gap-2.5">
            <span className="font-heading text-xl font-extrabold text-forest">LaporRW</span>
            <span className="inline-flex h-6 items-center rounded-full bg-soft px-2.5 text-[13px] font-semibold text-forest">Koordinator</span>
          </div>
        )}
        {keluar && <LogoutButton />}
      </div>
    </header>
  );
}
