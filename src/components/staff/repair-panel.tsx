'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { MapPin } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { finishRepairAction, startRepairAction } from '@/app/(staf)/tugas/actions';
import { Field, describedBy } from '@/components/auth/field';
import { PhotoCapture } from '@/components/staff/photo-capture';
import { RupiahInput } from '@/components/staff/rupiah-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDateTimeId } from '@/lib/labels';
import { finishSchema, type FinishFormInput, type FinishFormValues } from '@/lib/staff/schemas';
import type { StaffTask } from '@/lib/staff/types';
import { uploadEvidence } from '@/lib/upload';

export function RepairPanel({ task, demo }: { task: StaffTask; demo: boolean }) {
  const router = useRouter();
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const started = task.status === 'DIKERJAKAN';
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FinishFormInput, unknown, FinishFormValues>({ resolver: zodResolver(finishSchema), defaultValues: { note: '', actualDurationHours: '', actualCostRp: '' } });

  async function start() {
    setError(null);
    setStarting(true);
    const result = await startRepairAction(task.kasusId);
    setStarting(false);
    if (!result.ok) return setError(result.error);
    router.refresh();
  }

  async function onFinish(values: FinishFormValues) {
    setError(null);
    if (!photo) return setPhotoError('Foto sesudah perbaikan wajib diambil');
    let afterToken = 'demo-token';
    if (!demo) {
      const up = await uploadEvidence(photo, fetch, 'selesai');
      if (!up.ok) return setError(up.error.message);
      afterToken = up.data;
    }
    const result = await finishRepairAction({ kasusId: task.kasusId, form: values, afterToken });
    if (!result.ok) return setError(result.error);
    router.push('/tugas?selesai=perbaikan');
    router.refresh();
  }

  const area = 'w-full rounded-xl border border-[#c5d5cf] bg-white p-3 text-[15px] focus-visible:outline-2 focus-visible:outline-teal';
  return (
    <div className="grid gap-4 md:grid-cols-[1fr_1.2fr] md:items-start md:gap-5">
      <section className="flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-4 md:p-5">
        <h2 className="font-heading text-base font-bold text-forest md:text-[17px]">Jadwal</h2>
        <p className="text-sm md:text-[15px]">
          {task.scheduledStart && task.scheduledEnd ? `${formatDateTimeId(task.scheduledStart)} - ${formatDateTimeId(task.scheduledEnd)}` : 'Belum ada jadwal'} · {task.crewSize ?? '-'} petugas
        </p>
        <p className="flex items-center gap-1.5 text-sm md:text-[15px]">
          <MapPin aria-hidden className="size-4 text-brand" />
          {task.addressHint ?? 'Lokasi belum dirinci'}
        </p>
        {started ? (
          <p role="status" className="rounded-xl bg-progress-soft px-4 py-3 text-sm font-semibold text-progress-ink">
            Pekerjaan sedang dikerjakan.
          </p>
        ) : (
          <Button type="button" size="md" className="mt-1.5" onClick={start} disabled={starting}>
            {starting ? 'Memulai…' : 'Mulai'}
          </Button>
        )}
      </section>

      <form onSubmit={handleSubmit(onFinish)} noValidate className="flex flex-col gap-[18px] rounded-[20px] border border-line bg-white p-5 md:p-6" aria-labelledby="selesai-title">
        <h2 id="selesai-title" className="font-heading text-lg font-bold text-forest md:text-[19px]">
          Selesaikan pekerjaan
        </h2>
        {!started && <p className="text-sm text-muted">Tekan Mulai terlebih dahulu. Bagian ini aktif setelah pekerjaan dimulai.</p>}
        <fieldset disabled={!started || isSubmitting} className="flex flex-col gap-[18px]">
          <PhotoCapture label="Foto sesudah perbaikan (wajib)" onChange={(f) => { setPhoto(f); setPhotoError(undefined); }} error={photoError} disabled={!started} />
          <Field id="note" label="Catatan singkat (wajib)" error={errors.note?.message}>
            <textarea id="note" rows={3} aria-invalid={!!errors.note} className={area} {...register('note')} />
          </Field>
          <div className="grid gap-[18px] md:grid-cols-2 md:gap-4">
            <Field id="actualDurationHours" label="Durasi sebenarnya (jam, opsional)" error={errors.actualDurationHours?.message}>
              <Input id="actualDurationHours" inputMode="decimal" placeholder="Mis. 4" aria-describedby={describedBy('actualDurationHours', errors.actualDurationHours?.message)} {...register('actualDurationHours')} />
            </Field>
            <Field id="actualCostRp" label="Biaya sebenarnya (Rp, opsional)" error={errors.actualCostRp?.message}>
              <Controller control={control} name="actualCostRp" render={({ field }) => <RupiahInput id="actualCostRp" placeholder="850.000" value={field.value === undefined ? '' : String(field.value)} onChange={field.onChange} aria-describedby={describedBy('actualCostRp', errors.actualCostRp?.message)} />} />
            </Field>
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-ink">
            {error}
          </p>
        )}
        <Button type="submit" size="md" className="w-full" disabled={!started || isSubmitting}>
          {isSubmitting ? 'Mengirim…' : 'Selesai'}
        </Button>
      </form>
    </div>
  );
}
