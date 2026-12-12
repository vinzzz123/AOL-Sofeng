// [P02] Tugas Saya - lihat docs/peta-desain-petugas.md
import { PetugasShell } from '@/components/staff/petugas-shell';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PriorityBadge, StatusBadge } from '@/components/status-badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DAMAGE_TYPE_LABELS } from '@/config/constants';
import { formatDateTimeId } from '@/lib/labels';
import { getStaffApi } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';
import type { TaskKind } from '@/lib/staff/types';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Tugas Saya - LaporRW' };
export const dynamic = 'force-dynamic';

const KINDS: { kind: TaskKind; label: string; action: string }[] = [
  { kind: 'verifikasi', label: 'Verifikasi', action: 'Mulai verifikasi' },
  { kind: 'penilaian', label: 'Penilaian', action: 'Isi penilaian' },
  { kind: 'perbaikan', label: 'Perbaikan', action: 'Buka perbaikan' },
];
const ACTION: Record<TaskKind, string> = { verifikasi: 'Mulai verifikasi', penilaian: 'Isi penilaian', perbaikan: 'Buka perbaikan' };
const DONE_TEXT: Record<string, string> = { verifikasi: 'Verifikasi terkirim.', penilaian: 'Penilaian terkirim.', perbaikan: 'Perbaikan selesai. Terima kasih.' };
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function TugasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireStaff(['petugas']);
  const params = await searchParams;
  const tasks = await getStaffApi().listTasks(actor);
  const counts = Object.fromEntries(KINDS.map((k) => [k.kind, tasks.filter((t) => t.kind === k.kind).length])) as Record<TaskKind, number>;
  // Tanpa ?tab= berarti "Semua".
  const active: TaskKind | 'semua' = KINDS.find((k) => k.kind === first(params.tab))?.kind ?? 'semua';
  const visible = active === 'semua' ? tasks : tasks.filter((t) => t.kind === active);
  const doneMessage = DONE_TEXT[first(params.selesai) ?? ''];
  const chips = [{ key: 'semua', label: 'Semua', href: '/tugas', n: null as number | null }, ...KINDS.map((k) => ({ key: k.kind, label: k.label, href: `/tugas?tab=${k.kind}`, n: counts[k.kind] as number | null }))];

  return (
    <PetugasShell displayName={actor.displayName}>
    <main className="mx-auto flex max-w-[1100px] flex-col gap-4 px-4 pb-24 pt-6 md:gap-5 md:px-8 md:pb-12 md:pt-10">
      <h1 className="font-heading text-[26px] font-extrabold text-forest md:text-[32px]">Tugas Saya</h1>
      {doneMessage && (
        <p role="status" className="rounded-xl bg-done-soft px-4 py-3 text-sm font-medium text-done-ink">
          {doneMessage}
        </p>
      )}
      <nav aria-label="Jenis tugas" className="flex flex-wrap gap-2">
        {chips.map((c) => (
          <Link key={c.key} href={c.href} aria-current={active === c.key ? 'page' : undefined} className={cn('flex h-10 items-center rounded-full border px-3.5 text-[13px] font-semibold md:px-4 md:text-sm', active === c.key ? 'border-brand bg-brand text-white' : 'border-[#c5d5cf] bg-white text-forest hover:bg-soft')}>
            {c.label}
            {c.n !== null ? ` ${c.n}` : ''}
          </Link>
        ))}
      </nav>

      {visible.length === 0 ? (
        <Card className="text-center text-sm text-muted">Tidak ada tugas {active === 'semua' ? '' : `${active} `}untuk Anda saat ini.</Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {visible.map((t) => (
            <li key={`${t.kind}-${t.kasusId}`} className="flex flex-col gap-2 rounded-2xl border border-line bg-white p-4 md:flex-row md:items-center md:justify-between md:gap-6 md:px-6 md:py-5">
              <div className="flex min-w-0 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={t.status} />
                  <PriorityBadge priority={t.priorityLabel} />
                  <span className="hidden text-[13px] font-medium text-muted md:inline">{t.kasusId}</span>
                </div>
                <p className="text-[13px] font-medium text-muted md:hidden">{t.kasusId}</p>
                <h2 className="font-heading text-base font-bold leading-snug text-forest md:text-lg">{DAMAGE_TYPE_LABELS[t.damageType]}</h2>
                <p className="text-sm">{t.addressHint ?? 'Lokasi belum dirinci'}</p>
                {t.scheduledStart && (
                  <p className="text-sm">
                    {formatDateTimeId(t.scheduledStart)} · {t.crewSize ?? '-'} petugas
                  </p>
                )}
              </div>
              <Link href={`/tugas/${t.kasusId}/${t.kind}`} className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'mt-1 w-full whitespace-nowrap md:mt-0 md:w-auto md:px-6')}>
                {ACTION[t.kind]}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
    </PetugasShell>
  );
}
