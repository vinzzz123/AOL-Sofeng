// [P01] Beranda Petugas - lihat docs/peta-desain-petugas.md
import { PetugasShell } from '@/components/staff/petugas-shell';
import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { DAMAGE_TYPE_LABELS } from '@/config/constants';
import { formatDateTimeId } from '@/lib/labels';
import { getStaffApi } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Beranda Petugas - LaporRW' };
export const dynamic = 'force-dynamic';

export default async function BerandaPetugasPage() {
  const actor = await requireStaff(['petugas']);
  const tasks = await getStaffApi().listTasks(actor);
  const count = (kind: string) => tasks.filter((t) => t.kind === kind).length;
  const next = [...tasks].sort((a, b) => (a.scheduledStart ?? '9999').localeCompare(b.scheduledStart ?? '9999') || a.priorityLabel.localeCompare(b.priorityLabel))[0];
  const tiles = [
    { n: count('verifikasi'), label: 'Verifikasi', href: '/tugas?tab=verifikasi' },
    { n: count('penilaian'), label: 'Penilaian', href: '/tugas?tab=penilaian' },
    { n: count('perbaikan'), label: 'Perbaikan', href: '/tugas?tab=perbaikan' },
  ];

  return (
    <PetugasShell displayName={actor.displayName}>
    <main className="mx-auto flex max-w-[1100px] flex-col gap-5 px-4 pb-24 pt-6 md:gap-7 md:px-8 md:pb-12 md:pt-10">
      <div>
        <h1 className="font-heading text-[26px] font-extrabold text-forest md:text-4xl">Halo, {actor.displayName}</h1>
        <p className="mt-1 text-[15px] text-muted md:text-base">Tugas yang menunggu Anda.</p>
      </div>

      <div className="grid grid-cols-3 gap-2.5 md:gap-4">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="flex flex-col gap-0.5 rounded-2xl border border-line bg-white px-3 py-3.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal md:gap-1 md:p-5">
            <span className="font-heading text-[28px] font-extrabold leading-none text-forest md:text-4xl">{t.n}</span>
            <span className="text-[13px] font-semibold md:text-[15px]">{t.label}</span>
          </Link>
        ))}
      </div>

      <section className="flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-4 md:flex-row md:items-center md:justify-between md:gap-6 md:rounded-[20px] md:p-6">
        <div className="flex flex-col gap-1.5">
          <h2 className="font-heading text-base font-bold text-muted">Tugas berikutnya</h2>
          {next ? (
            <>
              <p className="text-[13px] font-medium text-muted">{next.kasusId}</p>
              <p className="font-heading text-[17px] font-bold text-forest md:text-[22px]">{DAMAGE_TYPE_LABELS[next.damageType]}</p>
              <p className="text-sm md:text-[15px]">
                {next.addressHint ?? 'Lokasi belum dirinci'}
                {next.scheduledStart ? ` · ${formatDateTimeId(next.scheduledStart)}` : ''}
              </p>
            </>
          ) : (
            <p className="text-sm text-muted">Tidak ada tugas saat ini.</p>
          )}
        </div>
        {next && (
          <Link href={`/tugas/${next.kasusId}/${next.kind}`} className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'mt-1 w-full whitespace-nowrap md:mt-0 md:w-auto md:px-7')}>
            {next.kind === 'verifikasi' ? 'Mulai verifikasi' : next.kind === 'penilaian' ? 'Isi penilaian' : 'Buka perbaikan'}
          </Link>
        )}
      </section>

      <Link href="/tugas" className="inline-flex h-11 w-fit items-center text-[15px] font-semibold text-brand underline">
        Lihat semua tugas
      </Link>
    </main>
    </PetugasShell>
  );
}
