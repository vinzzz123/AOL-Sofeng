// [K04] Kalender Jadwal - lihat docs/peta-desain-koordinator.md
import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import Link from 'next/link';
import { KoordBar } from '@/components/staff/koord-bar';
import { ScheduleForm } from '@/components/staff/schedule-form';
import { buttonVariants } from '@/components/ui/button';
import { DAMAGE_TYPE_LABELS, WORKING_HOURS } from '@/config/constants';
import { isValidDateKey } from '@/domain/schedule';
import { PRIORITY_META } from '@/lib/labels';
import { jakartaDate, jakartaParts } from '@/lib/staff/schedule';
import { getStaffApi } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Kalender Jadwal - LaporRW' };
export const dynamic = 'force-dynamic';

const HOUR_PX = 64;
const DAYS_SHOWN = 3; // desktop: 3 hari berturut-turut; HP: hanya hari pertama
const { startHour, endHour } = WORKING_HOURS;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const shiftDay = (dateKey: string, days: number) => jakartaParts(new Date(jakartaDate(dateKey, 12).getTime() + days * 86_400_000)).dateKey;
const dayLabel = (dateKey: string) => new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jakarta' }).format(jakartaDate(dateKey, 12));
const dayShort = (dateKey: string) => new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', timeZone: 'Asia/Jakarta' }).format(jakartaDate(dateKey, 12));
const hhmm = (iso: string) => new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).format(new Date(iso));
const pad = (n: number) => String(n).padStart(2, '0');

export default async function KalenderPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireStaff(['koordinator']);
  const requested = first((await searchParams).hari);
  const today = jakartaParts(new Date()).dateKey;
  const dateKey = requested && isValidDateKey(requested) ? requested : today;
  const dayKeys = Array.from({ length: DAYS_SHOWN }, (_, i) => shiftDay(dateKey, i));

  const api = getStaffApi();
  const [perDay, pending, workers] = await Promise.all([Promise.all(dayKeys.map((d) => api.listScheduleBlocks(actor, d))), api.listPendingSchedule(actor), api.listWorkers(actor)]);
  const hours = Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i);
  const workerCols = Math.max(1, workers.length);
  const gridColsStyle = { '--w-sm': workerCols, '--w-md': workerCols * DAYS_SHOWN } as CSSProperties;
  const lanes = dayKeys.flatMap((day, di) => workers.map((w) => ({ day, di, worker: w, blocks: perDay[di]!.filter((b) => b.workerId === w.id) })));

  return (
    <>
      <KoordBar back="/koordinator" backLabel="Beranda" />
      <main className="mx-auto flex max-w-[1100px] flex-col gap-4 px-4 pb-12 pt-5 md:gap-5 md:px-8 md:pt-8">
        <div>
          <h1 className="font-heading text-[26px] font-extrabold text-forest md:text-[30px]">Kalender jadwal</h1>
          <p className="mt-1 text-sm text-muted md:text-[15px]">
            Jam kerja {pad(startHour)}:00-{pad(endHour)}:00. Jadwal bentrok ditolak server.
          </p>
        </div>

        <nav aria-label="Pilih hari" className="flex flex-wrap items-center gap-2">
          <Link href={`/kalender?hari=${shiftDay(dateKey, -1)}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            ← Sebelumnya
          </Link>
          <Link href="/kalender" className={buttonVariants({ variant: dateKey === today ? 'primary' : 'outline', size: 'sm' })}>
            Hari ini
          </Link>
          <Link href={`/kalender?hari=${shiftDay(dateKey, 1)}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Berikutnya →
          </Link>
          <span className="ml-1 font-semibold text-forest" aria-live="polite">
            {dayLabel(dateKey)}
          </span>
        </nav>

        <div className="grid items-start gap-4 md:gap-5 lg:grid-cols-[300px_1fr]">
          <section aria-labelledby="menunggu" className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4">
            <h2 id="menunggu" className="font-heading text-base font-bold text-forest md:text-[17px]">
              Menunggu jadwal
            </h2>
            {pending.length === 0 ? (
              <p className="text-sm text-muted">Tidak ada kasus yang menunggu jadwal.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {pending.map((p) => (
                  <li key={p.kasusId} className="rounded-xl border border-line p-3">
                    <p className="text-xs text-muted">{p.kasusId}</p>
                    <p className="text-[15px] font-semibold text-forest">{DAMAGE_TYPE_LABELS[p.damageType]}</p>
                    <p className="text-[13px]">
                      {p.durationHours} jam · {p.crewSize} petugas · {PRIORITY_META[p.priorityLabel].label}
                    </p>
                    <ScheduleForm item={p} dateKey={dateKey} workers={workers.map((w) => ({ id: w.id, name: w.name }))} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Jadwal petugas" className="overflow-x-auto rounded-2xl border border-line bg-white p-4">
            <div className="grid grid-cols-[36px_repeat(var(--w-sm),minmax(0,1fr))] md:grid-cols-[50px_repeat(var(--w-md),minmax(0,1fr))]" style={gridColsStyle}>
              <span />
              {lanes.map((l) => (
                <span key={`h-${l.day}-${l.worker.id}`} className={cn('border-b border-line pb-2 text-center text-xs font-bold text-forest', l.di > 0 && 'max-md:hidden')}>
                  <span className="hidden md:inline">{dayShort(l.day)} · </span>
                  {l.worker.name}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-[36px_repeat(var(--w-sm),minmax(0,1fr))] md:grid-cols-[50px_repeat(var(--w-md),minmax(0,1fr))]" style={{ ...gridColsStyle, height: (endHour - startHour) * HOUR_PX }}>
              <div className="flex flex-col">
                {hours.slice(0, -1).map((h) => (
                  <span key={h} className="pt-0.5 text-xs text-muted" style={{ height: HOUR_PX }}>
                    {pad(h)}
                  </span>
                ))}
              </div>
              {lanes.map((l) => (
                <div key={`l-${l.day}-${l.worker.id}`} className={cn('relative border-l border-line', l.di > 0 && 'max-md:hidden')} style={{ backgroundImage: 'linear-gradient(#e1e8e3 1px, transparent 1px)', backgroundSize: `100% ${HOUR_PX}px` }}>
                  {l.blocks.map((b) => {
                    const s = jakartaParts(new Date(b.start)).hour;
                    const e = jakartaParts(new Date(b.end)).hour;
                    return (
                      <div key={`${b.kasusId}-${b.workerId}`} className="absolute inset-x-1 overflow-hidden rounded-lg bg-brand p-1.5 text-xs font-semibold text-white" style={{ top: (s - startHour) * HOUR_PX, height: Math.max((e - s) * HOUR_PX - 2, 28) }}>
                        {b.kasusId} {hhmm(b.start)}-{hhmm(b.end)}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            <ul className="sr-only">
              {lanes.flatMap((l) =>
                l.blocks.map((b) => (
                  <li key={`sr-${l.day}-${b.kasusId}-${b.workerId}`}>
                    {dayLabel(l.day)}, {b.kasusId}, {l.worker.name}, {hhmm(b.start)} sampai {hhmm(b.end)}
                  </li>
                )),
              )}
            </ul>
          </section>
        </div>
      </main>
    </>
  );
}
