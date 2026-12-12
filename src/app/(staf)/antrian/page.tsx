// [K02] Antrian Prioritas - lihat docs/peta-desain-koordinator.md
import type { Metadata } from 'next';
import Link from 'next/link';
import { KoordBar } from '@/components/staff/koord-bar';
import { PriorityBadge, StatusBadge } from '@/components/status-badge';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DAMAGE_TYPE_LABELS } from '@/config/constants';
import { getStaffApi } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';
import type { QueueItem } from '@/lib/staff/types';
import { cn } from '@/lib/utils';

export const metadata: Metadata = { title: 'Antrian Prioritas - LaporRW' };
export const dynamic = 'force-dynamic';

function nextAction(i: QueueItem): { label: string; href: string; primary: boolean } {
  if (i.status === 'DILAPORKAN') return { label: 'Tugaskan verifikasi', href: `/antrian/${i.kasusId}/tugaskan`, primary: true };
  if (i.status === 'TERVERIFIKASI') return { label: 'Tugaskan penilaian', href: `/antrian/${i.kasusId}/tugaskan`, primary: true };
  if (i.status === 'DALAM_PENILAIAN' && i.hasAssessment) return { label: 'Jadwalkan', href: '/kalender', primary: false };
  return { label: 'Lihat dan koreksi', href: `/kasus/${i.kasusId}`, primary: false };
}

function Flags({ item }: { item: QueueItem }) {
  return (
    <div className="mt-1 flex flex-wrap gap-1.5">
      {item.priorityManual && <Badge tone="info">Prioritas manual</Badge>}
      {item.possibleDuplicateOf && (
        <Link href={`/kasus/${item.kasusId}`}>
          <Badge tone="progress">Kemungkinan duplikat dari {item.possibleDuplicateOf}</Badge>
        </Link>
      )}
      {item.gpsFlagged && <Badge tone="danger">GPS petugas jauh dari lokasi</Badge>}
    </div>
  );
}

export default async function AntrianPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await requireStaff(['koordinator']);
  const params = await searchParams;
  const items = await getStaffApi().listQueue(actor);

  return (
    <>
    <KoordBar back="/koordinator" backLabel="Beranda" />
    <main className="mx-auto max-w-[1100px] px-4 pb-12 pt-5 md:px-8 md:pt-8">
      <h1 className="font-heading text-[26px] font-extrabold text-forest md:text-[30px]">Antrian prioritas</h1>
      <p className="mt-1 text-sm text-muted">Skor AI hanya saran. Koordinator dapat mengubah prioritas dengan alasan.</p>
      {params.berhasil === 'tugas' && (
        <p role="status" className="mt-4 rounded-xl bg-done-soft px-4 py-3 text-sm font-medium text-done-ink">
          Petugas sudah ditugaskan.
        </p>
      )}

      {items.length === 0 ? (
        <Card className="mt-6 text-center text-sm text-muted">Tidak ada kasus yang berjalan.</Card>
      ) : (
        <>
          <Card className="mt-6 hidden overflow-hidden p-0 md:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Antrian kasus menurut prioritas</caption>
              <thead className="bg-soft text-forest">
                <tr>
                  {['Skor', 'Kasus', 'Alasan AI', 'Pelapor', 'Status', 'Aksi'].map((h) => (
                    <th key={h} scope="col" className="px-5 py-3.5 text-[13px] font-bold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((i) => {
                  const action = nextAction(i);
                  return (
                    <tr key={i.kasusId} className="border-t border-line align-top first:border-t-0">
                      <td className="px-5 py-4">
                        <p className="font-heading text-[22px] font-extrabold leading-none text-forest">{i.priorityScore}</p>
                        <div className="mt-1.5">
                          <PriorityBadge priority={i.priorityLabel} />
                        </div>
                      </td>
                      <th scope="row" className="px-5 py-4 font-normal">
                        <Link href={`/kasus/${i.kasusId}`} className="font-bold text-forest hover:underline">
                          {i.kasusId}
                        </Link>
                        <p>{DAMAGE_TYPE_LABELS[i.damageType]}</p>
                        <Flags item={i} />
                      </th>
                      <td className="max-w-xs px-5 py-4 text-muted">{i.priorityReason ?? '-'}</td>
                      <td className="px-5 py-4">{i.distinctReporters} laporan</td>
                      <td className="px-5 py-4">
                        <StatusBadge status={i.status} />
                      </td>
                      <td className="px-5 py-4">
                        <Link href={action.href} className={cn(buttonVariants({ variant: action.primary ? 'primary' : 'outline', size: 'sm' }), 'whitespace-nowrap')}>
                          {action.label}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>

          <ul className="mt-6 space-y-3 md:hidden">
            {items.map((i) => {
              const action = nextAction(i);
              return (
                <li key={i.kasusId}>
                  <Card>
                    <div className="flex items-center justify-between">
                      <span className="font-heading text-[28px] font-extrabold leading-none text-forest">{i.priorityScore}</span>
                      <StatusBadge status={i.status} />
                    </div>
                    <p className="mt-2 flex items-center gap-2 text-xs text-muted">
                      <Link href={`/kasus/${i.kasusId}`} className="font-semibold">
                        {i.kasusId}
                      </Link>
                      · {i.distinctReporters} laporan <PriorityBadge priority={i.priorityLabel} />
                    </p>
                    <p className="mt-1 font-heading text-base font-bold text-forest">{DAMAGE_TYPE_LABELS[i.damageType]}</p>
                    <p className="text-sm">{i.priorityReason ?? '-'}</p>
                    <Flags item={i} />
                    <Link href={action.href} className={cn(buttonVariants({ variant: action.primary ? 'primary' : 'outline', size: 'md' }), 'mt-3 w-full')}>
                      {action.label}
                    </Link>
                  </Card>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </main>
    </>
  );
}
