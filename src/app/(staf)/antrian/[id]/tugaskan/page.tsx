// [K03] Tugaskan Petugas - lihat docs/peta-desain-koordinator.md
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AssignForm } from '@/components/staff/assign-form';
import { KoordBar } from '@/components/staff/koord-bar';
import { PriorityBadge, StatusBadge } from '@/components/status-badge';
import { DAMAGE_TYPE_LABELS } from '@/config/constants';
import { getStaffApi } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';

export const metadata: Metadata = { title: 'Tugaskan Petugas - LaporRW' };
export const dynamic = 'force-dynamic';

export default async function TugaskanPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff(['koordinator']);
  const { id } = await params;
  const kasus = await getStaffApi().getCoordinatorKasus(actor, id);
  if (!kasus) notFound();
  const kind = kasus.status === 'DILAPORKAN' ? 'Verifikasi' : kasus.status === 'TERVERIFIKASI' ? 'Penilaian' : null;
  if (!kind) notFound();
  const workers = await getStaffApi().listWorkers(actor);

  return (
    <>
      <KoordBar back="/antrian" backLabel="Antrian" />
      <main className="mx-auto flex max-w-[640px] flex-col gap-4 px-4 pb-12 pt-5 md:gap-5 md:px-6 md:pt-8">
        <div className="flex flex-col gap-1">
          <p className="text-[13px] font-medium text-muted">
            {kasus.kasusId} · Skor AI {kasus.priorityScore}
          </p>
          <h1 className="font-heading text-2xl font-extrabold text-forest md:text-[28px]">Tugaskan petugas</h1>
          <p className="text-sm md:text-[15px]">
            {DAMAGE_TYPE_LABELS[kasus.damageType]} · {kasus.addressHint ?? 'Lokasi belum dirinci'}
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            <StatusBadge status={kasus.status} />
            <PriorityBadge priority={kasus.priorityLabel} />
          </div>
        </div>
        <div className="rounded-[20px] border border-line bg-white p-5 md:p-6">
          <AssignForm kasusId={kasus.kasusId} workers={workers} taskLabel={kind} />
        </div>
      </main>
    </>
  );
}
