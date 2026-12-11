'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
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
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AssignmentFormInput, unknown, AssignmentFormValues>({ resolver: zodResolver(assignmentSchema), defaultValues: { workerCount: 1, workerId: workers[0]?.id ?? '', note: '' } });
  const count = Number(useWatch({ control, name: 'workerCount' }));

  async function onSubmit(values: AssignmentFormValues) {
    setFormError(null);
    const result = await assignAction({ kasusId, form: values, allWorkerIds: workers.map((w) => w.id) });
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
      <fieldset aria-describedby={describedBy('workerCount', errors.workerCount?.message, true)}>
        <legend className="mb-1.5 text-sm font-semibold text-forest">Jumlah petugas</legend>
        <div className="grid grid-cols-2 gap-2">
          {[1, 2].map((n) => (
            <label key={n} className="cursor-pointer">
              <input type="radio" value={n} className="peer sr-only" {...register('workerCount')} />
              <span className="flex h-12 items-center justify-center rounded-xl border border-[#c5d5cf] bg-white text-[15px] font-semibold text-forest peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-teal">{n} petugas</span>
            </label>
          ))}
        </div>
        <p id="workerCount-hint" className="mt-1.5 text-[13px] leading-snug text-muted">
          Pilih 1 atau 2. Jika 2, kedua petugas ditugaskan sekaligus.
        </p>
        {errors.workerCount && (
          <p id="workerCount-error" role="alert" className="mt-1.5 text-sm font-medium text-danger-ink">
            {errors.workerCount.message}
          </p>
        )}
      </fieldset>
      <Field id="workerId" label="Petugas" hint={count === 1 ? 'Dipilih jika jumlah petugas 1.' : 'Tidak dipakai: kedua petugas ditugaskan.'} error={errors.workerId?.message}>
        <Select id="workerId" disabled={count !== 1} aria-describedby={describedBy('workerId', errors.workerId?.message, true)} className="disabled:bg-[#eef2f0] disabled:text-[#8a9892]" {...register('workerId')}>
          {workers.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name} ({w.activeTasks} tugas aktif)
            </option>
          ))}
        </Select>
      </Field>
      <Field id="note" label="Catatan (opsional)" error={errors.note?.message}>
        <textarea id="note" rows={3} className="w-full rounded-xl border border-[#c5d5cf] bg-white p-3 text-[15px] focus-visible:outline-2 focus-visible:outline-teal" {...register('note')} />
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
