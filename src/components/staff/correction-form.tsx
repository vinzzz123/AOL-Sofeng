'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { correctAction } from '@/app/(staf)/koordinator/actions';
import { Field, describedBy } from '@/components/auth/field';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { KASUS_STATUSES } from '@/domain/status';
import { PRIORITY_META, STATUS_META } from '@/lib/labels';
import { correctionSchema, type CorrectionFormInput, type CorrectionFormValues } from '@/lib/staff/schemas';

export function CorrectionForm({ kasusId }: { kasusId: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CorrectionFormInput, unknown, CorrectionFormValues>({ resolver: zodResolver(correctionSchema), defaultValues: { priority: '', status: '', reason: '' } });

  async function onSubmit(values: CorrectionFormValues) {
    setFormError(null);
    setSaved(false);
    const result = await correctAction({ kasusId, form: values });
    if (!result.ok) return setFormError(result.error);
    setSaved(true);
    reset();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <Field id="priority" label="Ubah prioritas" error={errors.priority?.message}>
        <Select id="priority" aria-describedby={describedBy('priority', errors.priority?.message)} {...register('priority')}>
          <option value="">Tidak diubah</option>
          {Object.entries(PRIORITY_META).map(([key, m]) => (
            <option key={key} value={key}>
              {m.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="status" label="Ubah status" error={errors.status?.message}>
        <Select id="status" {...register('status')}>
          <option value="">Tidak diubah</option>
          {KASUS_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_META[s].label}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="reason" label="Alasan (wajib)" error={errors.reason?.message}>
        <textarea id="reason" rows={3} aria-invalid={!!errors.reason} aria-describedby={describedBy('reason', errors.reason?.message)} className="w-full rounded-xl border border-[#c5d5cf] bg-white p-3 text-[15px] focus-visible:outline-2 focus-visible:outline-teal" {...register('reason')} />
      </Field>
      {formError && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-ink">
          {formError}
        </p>
      )}
      {saved && (
        <p role="status" className="rounded-xl bg-done-soft px-4 py-3 text-sm font-medium text-done-ink">
          Koreksi disimpan dan dicatat.
        </p>
      )}
      <Button type="submit" size="md" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? 'Menyimpan…' : 'Simpan koreksi'}
      </Button>
      <p className="text-sm text-muted">Setiap koreksi dicatat dengan siapa dan kapan. Prioritas manual tidak ditimpa AI.</p>
    </form>
  );
}
