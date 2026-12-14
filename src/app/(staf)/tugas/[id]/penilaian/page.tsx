// [P04] Penilaian - lihat docs/peta-desain-petugas.md
import { TaskEvidence } from '@/components/staff/evidence-media';
import { PetugasShell } from '@/components/staff/petugas-shell';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AssessmentForm } from '@/components/staff/assessment-form';
import { TaskHeader } from '@/components/staff/task-header';
import { getStaffApi } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';

export const metadata: Metadata = { title: 'Penilaian - LaporRW' };
export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff(['petugas']);
  const { id } = await params;
  const task = await getStaffApi().getTask(actor, id, 'penilaian');
  if (!task) notFound();
  return (
    <PetugasShell displayName={actor.displayName}>
    <main className="mx-auto max-w-[720px] px-4 pb-24 pt-2 md:px-8 md:pb-12 md:pt-6">
      <TaskHeader task={task} title="Penilaian" />
      <TaskEvidence items={task.evidence ?? []} />
      <AssessmentForm kasusId={task.kasusId} />
    </main>
    </PetugasShell>
  );
}
