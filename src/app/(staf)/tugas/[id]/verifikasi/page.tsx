// [P03] Verifikasi - lihat docs/peta-desain-petugas.md
import { TaskEvidence } from '@/components/staff/evidence-media';
import { PetugasShell } from '@/components/staff/petugas-shell';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { VerificationForm } from '@/components/staff/verification-form';
import { TaskHeader } from '@/components/staff/task-header';
import { getStaffApi, staffApiSource } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';

export const metadata: Metadata = { title: 'Verifikasi - LaporRW' };
export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff(['petugas']);
  const { id } = await params;
  const task = await getStaffApi().getTask(actor, id, 'verifikasi');
  if (!task) notFound();
  const demo = staffApiSource() === 'contoh';
  return (
    <PetugasShell displayName={actor.displayName}>
    <main className="mx-auto max-w-[1100px] px-4 pb-24 pt-2 md:px-8 md:pb-12 md:pt-6">
      <TaskHeader task={task} title="Verifikasi" />
      <TaskEvidence items={task.evidence ?? []} />
      <VerificationForm task={task} demo={demo} />
    </main>
    </PetugasShell>
  );
}
