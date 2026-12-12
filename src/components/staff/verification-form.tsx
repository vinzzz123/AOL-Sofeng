'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { verifyAction } from '@/app/(staf)/tugas/actions';
import { Field, describedBy } from '@/components/auth/field';
import { PhotoCapture } from '@/components/staff/photo-capture';
import { Button } from '@/components/ui/button';
import { MapPin } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { SEVERITY_SCALE } from '@/config/constants';
import { evaluateWorkerArrivalDistance, isValidCoordinate } from '@/domain/geo';
import { verificationSchema, type VerificationFormInput, type VerificationFormValues } from '@/lib/staff/schemas';
import type { StaffTask } from '@/lib/staff/types';
import { uploadEvidence } from '@/lib/upload';
import { cn } from '@/lib/utils';

interface Gps {
  lat: number;
  lng: number;
}

export function VerificationForm({ task, demo }: { task: StaffTask; demo: boolean }) {
  const router = useRouter();
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string>();
  const [gps, setGps] = useState<Gps | null>(null);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<VerificationFormInput, unknown, VerificationFormValues>({ resolver: zodResolver(verificationSchema), defaultValues: { decision: 'valid', notes: '', rejectedReason: '' } });
  const decision = useWatch({ control, name: 'decision' });
  const arrivalState = (() => {
    if (!gps) return { arrival: null, error: null };
    try {
      return { arrival: evaluateWorkerArrivalDistance(task.lat, task.lng, gps.lat, gps.lng), error: null };
    } catch {
      return { arrival: null, error: 'Koordinat lokasi tidak valid. Coba ambil ulang lokasi.' };
    }
  })();

  function locate() {
    setGpsMessage(null);
    if (!navigator.geolocation) return setGpsMessage('Peramban tidak mendukung lokasi.');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        if (!isValidCoordinate(p.coords.latitude, p.coords.longitude)) {
          setGps(null);
          setGpsMessage('Koordinat GPS tidak valid. Coba ambil lokasi lagi.');
          return;
        }
        setGps({ lat: p.coords.latitude, lng: p.coords.longitude });
      },
      () => setGpsMessage('Lokasi tidak dapat diambil. Periksa izin lokasi lalu coba lagi.'),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  async function onSubmit(values: VerificationFormValues) {
    setFormError(null);
    let arrivalToken: string | null = null;
    if (values.decision === 'valid') {
      if (!photo) return setPhotoError('Foto kedatangan wajib diambil');
      if (demo) arrivalToken = 'demo-token';
      else {
        const up = await uploadEvidence(photo, fetch, 'verifikasi');
        if (!up.ok) return setFormError(up.error.message);
        arrivalToken = up.data;
      }
    }
    const result = await verifyAction({ kasusId: task.kasusId, form: values, arrivalToken, workerLat: gps?.lat ?? null, workerLng: gps?.lng ?? null });
    if (!result.ok) return setFormError(result.error);
    router.push('/tugas?selesai=verifikasi');
    router.refresh();
  }

  const box = 'flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 md:p-5';
  const heading = 'font-heading text-base font-bold text-forest md:text-[17px]';
  const area = 'w-full rounded-xl border border-[#c5d5cf] bg-white p-3 text-[15px] focus-visible:outline-2 focus-visible:outline-teal';

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 md:grid-cols-2 md:items-start md:gap-5">
      <div className="flex flex-col gap-3 md:col-span-2">
        {arrivalState.arrival ? (
          <p role="status" className={cn('flex items-start gap-2.5 rounded-2xl px-4 py-3.5 text-sm font-semibold leading-snug', arrivalState.arrival.withinThreshold ? 'bg-done-soft text-done-ink' : 'bg-progress-soft text-progress-ink')}>
            <MapPin aria-hidden className="mt-0.5 size-5 flex-none" />
            {arrivalState.arrival.withinThreshold
              ? `GPS Anda ${Math.round(arrivalState.arrival.distanceMeters)} m dari titik laporan. Sesuai.`
              : `${arrivalState.arrival.warningMessage ?? 'Anda jauh dari titik laporan.'} Tetap bisa dikirim; koordinator akan diberi tanda.`}
          </p>
        ) : (
          <div className={box}>
            <h2 className={heading}>Lokasi Anda</h2>
            <Button type="button" variant="outline" size="md" className="md:self-start" onClick={locate}>
              Cek lokasi saya
            </Button>
          </div>
        )}
        {(gpsMessage ?? arrivalState.error) && (
          <p role="alert" className="text-sm font-medium text-danger-ink">
            {gpsMessage ?? arrivalState.error}
          </p>
        )}
      </div>

      {decision === 'valid' ? (
        <>
          <div className="flex flex-col gap-4">
            <section className={box}>
              <h2 className={heading}>Foto kedatangan</h2>
              <PhotoCapture label="Ambil foto di lokasi" onChange={(f) => { setPhoto(f); setPhotoError(undefined); }} error={photoError} />
            </section>
          </div>

          <div className="flex flex-col gap-4">
            <section className={box}>
              <fieldset aria-describedby={errors.severity ? 'severity-error' : undefined}>
                <legend className={cn(heading, 'mb-3')}>Tingkat keparahan</legend>
                <div className="grid grid-cols-2 gap-2">
                  {([1, 2, 3, 4] as const).map((n) => (
                    <label key={n} className="cursor-pointer">
                      <input type="radio" value={n} className="peer sr-only" {...register('severity')} />
                      <span title={SEVERITY_SCALE[n].description} className="flex h-12 items-center justify-center rounded-xl border border-[#c5d5cf] bg-white text-[15px] font-semibold text-forest peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-teal">
                        {SEVERITY_SCALE[n].label}
                      </span>
                    </label>
                  ))}
                </div>
                {errors.severity && (
                  <p id="severity-error" role="alert" className="mt-1.5 text-sm font-medium text-danger-ink">
                    {errors.severity.message}
                  </p>
                )}
              </fieldset>
              <Field id="estimatedDurationHours" label="Perkiraan durasi (jam)" error={errors.estimatedDurationHours?.message}>
                <Input id="estimatedDurationHours" inputMode="decimal" placeholder="Mis. 6" aria-describedby={describedBy('estimatedDurationHours', errors.estimatedDurationHours?.message)} {...register('estimatedDurationHours')} />
              </Field>
              <Field id="notes" label="Catatan (opsional)" hint="Dapat tampil di linimasa publik; hindari menulis nomor HP atau identitas warga." error={errors.notes?.message}>
                <textarea id="notes" rows={2} aria-describedby={describedBy('notes', errors.notes?.message, true)} className={area} {...register('notes')} />
              </Field>
            </section>
            {renderActions()}
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-4 md:col-span-2 md:max-w-xl">
          <section className={box}>
            <Field id="rejectedReason" label="Alasan penolakan (wajib)" error={errors.rejectedReason?.message}>
              <textarea id="rejectedReason" rows={4} aria-invalid={!!errors.rejectedReason} className={area} {...register('rejectedReason')} />
            </Field>
          </section>
          {renderActions()}
        </div>
      )}
    </form>
  );

  // Dua tombol di dasar form: Terverifikasi / Tolak, atau Tolak laporan / Kembali.
  function renderActions() {
    return (
      <div className="flex flex-col gap-3">
        {formError && (
          <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-ink">
            {formError}
          </p>
        )}
        {decision === 'valid' ? (
          <>
            <Button type="submit" size="md" disabled={isSubmitting}>
              {isSubmitting ? 'Mengirim…' : 'Terverifikasi'}
            </Button>
            <button type="button" onClick={() => setValue('decision', 'tolak')} className="flex h-12 items-center justify-center rounded-xl border-2 border-danger-ink bg-white text-base font-semibold text-danger-ink hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-teal">
              Tolak (alasan wajib)
            </button>
          </>
        ) : (
          <>
            <button type="submit" disabled={isSubmitting} className="flex h-12 items-center justify-center rounded-xl bg-danger-ink text-base font-semibold text-white hover:opacity-90 focus-visible:outline-2 focus-visible:outline-teal disabled:opacity-50">
              {isSubmitting ? 'Mengirim…' : 'Tolak laporan'}
            </button>
            <Button type="button" variant="outline" size="md" onClick={() => setValue('decision', 'valid')}>
              Kembali
            </Button>
          </>
        )}
      </div>
    );
  }
}
