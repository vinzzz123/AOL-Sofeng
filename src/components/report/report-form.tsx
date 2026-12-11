'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Field, describedBy } from '@/components/auth/field';
import { DamageTypePicker } from '@/components/report/damage-type-picker';
import { LocationPicker } from '@/components/report/location-picker';
import { MediaPicker, type MediaItem } from '@/components/report/media-picker';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { UPLOAD_LIMITS } from '@/config/constants';
import { postJson } from '@/lib/api-client';
import { reportSchema, type ReportInput, type ReportValues } from '@/lib/report-schema';
import { uploadEvidence } from '@/lib/upload';

interface CreateResponse {
  laporanId: string;
  kasusId: string;
  status: string;
  createdAt: string;
  aiPending: boolean;
}

export function ReportForm({ demo = false }: { demo?: boolean }) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [mediaError, setMediaError] = useState<string>();
  const [progress, setProgress] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<CreateResponse | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReportInput, unknown, ReportValues>({
    resolver: zodResolver(reportSchema),
    defaultValues: { damageType: undefined, location: null, description: '', addressHint: '' },
  });

  function changeItems(next: MediaItem[]) {
    setItems(next);
    if (next.length >= UPLOAD_LIMITS.minFiles) setMediaError(undefined);
  }

  async function onSubmit(values: ReportValues) {
    setFormError(null);
    if (items.length < UPLOAD_LIMITS.minFiles) {
      setMediaError('Tambahkan minimal 1 foto atau video sebagai bukti');
      return;
    }
    if (demo) {
      setFormError('Mode contoh: Supabase belum dikonfigurasi, laporan tidak dikirim.');
      return;
    }

    const tokens: string[] = [];
    for (const [index, item] of items.entries()) {
      setProgress(`Mengunggah berkas ${index + 1} dari ${items.length}…`);
      const result = await uploadEvidence(item.file);
      if (!result.ok) {
        setProgress(null);
        setFormError(`${item.file.name}: ${result.error.message}`);
        return;
      }
      tokens.push(result.data);
    }

    setProgress('Mengirim laporan…');
    const location = values.location;
    const result = await postJson<CreateResponse>('/api/laporan', {
      damageType: values.damageType,
      description: values.description,
      lat: location.lat,
      lng: location.lng,
      addressHint: values.addressHint?.trim() || undefined,
      attachmentTokens: tokens,
    });
    setProgress(null);
    if (!result.ok) {
      setFormError(result.error.message);
      return;
    }
    setDone(result.data);
  }

  if (done) {
    return (
      <Card className="mx-auto max-w-xl p-8 text-center" role="status">
        <h1 className="font-heading text-2xl font-bold">Laporan terkirim</h1>
        <p className="mt-3">
          ID laporan Anda <strong className="text-forest">{done.laporanId}</strong>.
        </p>
        <p className="mt-1 text-sm text-muted">
          Laporan masuk ke kasus <strong>{done.kasusId}</strong>. Jika ternyata sama dengan kasus yang sudah ada, laporan akan digabung otomatis dan Anda dapat melihatnya di Laporan Saya.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/laporan-saya" className={buttonVariants({ variant: 'primary', size: 'lg' })}>
            Lihat Laporan Saya
          </Link>
          <button type="button" className={buttonVariants({ variant: 'outline', size: 'lg' })} onClick={() => { reset(); setItems([]); setDone(null); }}>
            Buat laporan lain
          </button>
        </div>
      </Card>
    );
  }

  const busy = isSubmitting || progress !== null;
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="mx-auto w-full max-w-[1120px]">
      <h1 className="font-heading text-2xl font-bold md:text-3xl">Buat Laporan</h1>
      <p className="mb-6 mt-1.5 text-sm text-muted">Isi data kerusakan. Anda langsung mendapat ID laporan setelah mengirim.</p>
      {demo && (
        <p role="status" className="mb-6 rounded-xl bg-progress-soft px-4 py-3 text-sm text-progress-ink">
          Mode contoh: Supabase belum dikonfigurasi, jadi laporan tidak akan terkirim.
        </p>
      )}

      <div className="grid gap-8 md:grid-cols-2 md:gap-10">
        <div className="space-y-6">
          <Controller control={control} name="damageType" render={({ field }) => <DamageTypePicker value={field.value} onChange={field.onChange} error={errors.damageType?.message} />} />
          <Controller control={control} name="location" render={({ field }) => <LocationPicker value={field.value} onChange={field.onChange} error={errors.location?.message} />} />
          <Field id="addressHint" label="Patokan alamat (opsional)" error={errors.addressHint?.message}>
            <Input id="addressHint" placeholder="Mis. depan Jalan Anggrek No. 12" aria-describedby={describedBy('addressHint', errors.addressHint?.message)} {...register('addressHint')} />
          </Field>
        </div>

        <div className="space-y-6">
          <MediaPicker items={items} onChange={changeItems} error={mediaError} disabled={busy} />
          <Field id="description" label="Deskripsi" error={errors.description?.message}>
            <textarea id="description" rows={5} aria-invalid={!!errors.description} aria-describedby={describedBy('description', errors.description?.message)} className="w-full rounded-xl border border-[#c5cfc8] bg-white p-4 text-[15px] focus-visible:outline-2 focus-visible:outline-teal" {...register('description')} />
          </Field>
          <Card className="text-sm text-muted">Foto dan teks dianalisis AI. Hindari wajah orang dan plat nomor.</Card>
          {progress && (
            <p role="status" className="text-sm font-medium text-brand">
              {progress}
            </p>
          )}
          {formError && (
            <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-ink">
              {formError}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? 'Mengirim…' : 'Kirim laporan'}
          </Button>
        </div>
      </div>
    </form>
  );
}
