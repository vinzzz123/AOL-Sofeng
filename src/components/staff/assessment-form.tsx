'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { assessAction } from '@/app/(staf)/tugas/actions';
import { Field, describedBy } from '@/components/auth/field';
import { RupiahInput } from '@/components/staff/rupiah-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { assessmentSchema, type AssessmentFormInput, type AssessmentFormValues } from '@/lib/staff/schemas';

export function AssessmentForm({ kasusId }: { kasusId: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AssessmentFormInput, unknown, AssessmentFormValues>({ resolver: zodResolver(assessmentSchema), defaultValues: { materialsNeeded: '', notes: '' } });

  async function onSubmit(values: AssessmentFormValues) {
    setFormError(null);
    const result = await assessAction({ kasusId, form: values });
    if (!result.ok) return setFormError(result.error);
    router.push('/tugas?selesai=penilaian');
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-[18px] rounded-[20px] border border-line bg-white p-5 md:p-6">
      <div className="grid gap-[18px] md:grid-cols-2 md:gap-4">
      <Field id="estimatedDurationHours" label="Perkiraan durasi (jam)" error={errors.estimatedDurationHours?.message}>
        <Input id="estimatedDurationHours" inputMode="decimal" placeholder="Mis. 6" aria-describedby={describedBy('estimatedDurationHours', errors.estimatedDurationHours?.message)} {...register('estimatedDurationHours')} />
      </Field>
      <Field id="estimatedCostRp" label="Perkiraan biaya (Rp)" error={errors.estimatedCostRp?.message} hint="Hanya terlihat petugas dan koordinator.">
        <Controller control={control} name="estimatedCostRp" render={({ field }) => <RupiahInput id="estimatedCostRp" placeholder="1.500.000" value={field.value === undefined ? '' : String(field.value)} onChange={field.onChange} aria-describedby={describedBy('estimatedCostRp', errors.estimatedCostRp?.message, true)} />} />
      </Field>
      </div>
      <Field id="materialsNeeded" label="Bahan dan alat" error={errors.materialsNeeded?.message}>
        <textarea id="materialsNeeded" rows={3} aria-invalid={!!errors.materialsNeeded} className="w-full rounded-xl border border-[#c5d5cf] bg-white p-3 text-[15px] focus-visible:outline-2 focus-visible:outline-teal" {...register('materialsNeeded')} />
      </Field>
      <Field id="crewSizeNeeded" label="Jumlah petugas untuk perbaikan" error={errors.crewSizeNeeded?.message} hint="Isi manual: 1 atau 2 (tersedia 2 petugas). Pekerjaan 2 petugas butuh keduanya bebas saat dijadwalkan.">
        <Input id="crewSizeNeeded" type="number" inputMode="numeric" min={1} max={2} aria-describedby={describedBy('crewSizeNeeded', errors.crewSizeNeeded?.message, true)} {...register('crewSizeNeeded')} />
      </Field>
      <Field id="notes" label="Catatan (opsional)" error={errors.notes?.message}>
        <textarea id="notes" rows={3} className="w-full rounded-xl border border-[#c5d5cf] bg-white p-3 text-[15px] focus-visible:outline-2 focus-visible:outline-teal" {...register('notes')} />
      </Field>
      {formError && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-ink">
          {formError}
        </p>
      )}
      <Button type="submit" size="md" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? 'Mengirim…' : 'Kirim penilaian'}
      </Button>
    </form>
  );
}
