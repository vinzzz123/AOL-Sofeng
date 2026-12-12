// [K01] Beranda Koordinator - lihat docs/peta-desain-koordinator.md
import type { Metadata } from 'next';
import Link from 'next/link';
import { KoordBar } from '@/components/staff/koord-bar';
import { getStaffApi } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';

export const metadata: Metadata = { title: 'Beranda Koordinator - LaporRW' };
export const dynamic = 'force-dynamic';

export default async function BerandaKoordinatorPage() {
  const actor = await requireStaff(['koordinator']);
  const [queue, pending] = await Promise.all([getStaffApi().listQueue(actor), getStaffApi().listPendingSchedule(actor)]);
  const awaitingAssign = queue.filter((i) => i.status === 'DILAPORKAN' || i.status === 'TERVERIFIKASI').length;
  const running = queue.filter((i) => i.status === 'DIJADWALKAN' || i.status === 'DIKERJAKAN').length;
  const needsCheck = queue.filter((i) => i.possibleDuplicateOf || i.gpsFlagged).length;
  const stats = [
    { n: awaitingAssign, label: 'Menunggu penugasan', href: '/antrian' },
    { n: pending.length, label: 'Menunggu jadwal', href: '/kalender' },
    { n: running, label: 'Berjalan', href: '/antrian' },
    { n: needsCheck, label: 'Perlu dicek', href: '/antrian' },
  ];
  const menu = [
    { no: '1', title: 'Antrian prioritas', text: 'Kasus baru diurutkan skor AI, siap ditugaskan.', href: '/antrian' },
    { no: '2', title: 'Kalender jadwal', text: 'Atur jadwal perbaikan dalam jam kerja.', href: '/kalender' },
    { no: '3', title: 'Koreksi kasus', text: 'Ubah prioritas, status, gabung atau pisah laporan. Pilih kasusnya dari antrian.', href: '/antrian' },
  ];

  return (
    <>
      <KoordBar keluar />
      <main className="mx-auto flex max-w-[1100px] flex-col gap-5 px-4 pb-12 pt-6 md:gap-8 md:px-8 md:pt-10">
        <div>
          <h1 className="font-heading text-[26px] font-extrabold text-forest md:text-4xl">Halo, Koordinator</h1>
          <p className="mt-1 text-[15px] text-muted md:text-base">Ringkasan hari ini.</p>
        </div>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-4">
          {stats.map((s) => (
            <Link key={s.label} href={s.href} className="flex flex-col gap-0.5 rounded-2xl border border-line bg-white p-3.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal md:gap-1 md:p-5">
              <span className="font-heading text-[28px] font-extrabold leading-none text-forest md:text-4xl">{s.n}</span>
              <span className="text-[13px] font-semibold md:text-sm">{s.label}</span>
            </Link>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-3 md:gap-4">
          {menu.map((m) => (
            <Link key={m.title} href={m.href} className="flex flex-col gap-1 rounded-2xl border border-line bg-white p-4 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal md:min-h-[150px] md:gap-2 md:rounded-[20px] md:p-6">
              <span aria-hidden className="hidden size-11 items-center justify-center rounded-xl bg-soft font-heading text-lg font-extrabold text-brand md:flex">
                {m.no}
              </span>
              <span className="font-heading text-lg font-bold text-forest md:text-xl">{m.title}</span>
              <span className="text-sm leading-relaxed text-muted">{m.text}</span>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}
