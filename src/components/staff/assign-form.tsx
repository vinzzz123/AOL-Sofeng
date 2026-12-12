'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { assignAction } from '@/app/(staf)/koordinator/actions';
import { Field, describedBy } from '@/components/auth/field';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { assignmentSchema, type AssignmentFormInput, type AssignmentFormValues } from '@/lib/staff/schemas';
import type { WorkerInfo } from '@/lib/staff/types';

export function AssignForm({ kasusId, workers, taskLabel }: { kasusId: string; workers: WorkerInfo[]; taskLabel: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AssignmentFormInput, unknown, AssignmentFormValues>({ resolver: zodResolver(assignmentSchema), defaultValues: { workerId: workers[0]?.id ?? '', note: '' } });

  async function onSubmit(values: AssignmentFormValues) {
    setFormError(null);
    const result = await assignAction({ kasusId, form: values });
    if (!result.ok) return setFormError(result.error);
    router.push('/antrian?berhasil=tugas');
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-[18px]">
      <div>
        <p className="mb-1.5 text-sm font-semibold text-forest">Tugas</p>
        <p className="flex h-12 items-center rounded-xl border border-line bg-soft px-4 text-[15px] font-semibold text-forest">{taskLabel}</p>
      </div>
      <Field id="workerId" label="Petugas" hint="Satu petugas per tugas. Tim perbaikan 1-2 petugas dipilih saat menjadwalkan." error={errors.workerId?.message}>
        <Select id="workerId" aria-describedby={describedBy('workerId', errors.workerId?.message, true)} {...register('workerId')}>
          {workers.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ({w.activeTasks} tugas aktif)
            </option>
          ))}
        </Select>
      </Field>
      <Field id="note" label="Catatan (opsional)" hint="Dapat tampil di linimasa publik; hindari menulis nomor HP atau identitas warga." error={errors.note?.message}>
        <textarea id="note" rows={3} aria-describedby={describedBy('note', errors.note?.message, true)} className="w-full rounded-xl border border-[#c5d5cf] bg-white p-3 text-[15px] focus-visible:outline-2 focus-visible:outline-teal" {...register('note')} />
      </Field>
      {formError && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-ink">
          {formError}
        </p>
      )}
      <Button type="submit" size="md" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? 'Menugaskan…' : 'Tugaskan'}
      </Button>
    </form>
  );
}
