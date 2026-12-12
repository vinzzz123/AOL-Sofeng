'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Field, describedBy } from '@/components/auth/field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { postJson } from '@/lib/api-client';
import { compactPhone, wargaPhoneSchema, type WargaPhoneValues } from '@/lib/auth-schemas';
import { resendAtFrom, saveLoginFlow } from '@/lib/login-flow';

interface OtpRequestResponse {
  ok: boolean;
  phoneMasked: string;
  retryAfterSeconds: number;
}

/** W02 - langkah 1: nomor HP. Setelah kode terkirim, pindah ke halaman /masuk/otp (W03). */
export function WargaPhoneForm({ next }: { next: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<WargaPhoneValues>({
    resolver: zodResolver(wargaPhoneSchema),
    defaultValues: { phone: '', displayName: '', consentAccepted: false },
  });

  async function onSubmit(values: WargaPhoneValues) {
    setFormError(null);
    const phone = compactPhone(values.phone);
    const result = await postJson<OtpRequestResponse>('/api/auth/otp/request', { phone });
    if (!result.ok) {
      setFormError(result.error.message);
      return;
    }
    saveLoginFlow({
      phone,
      displayName: values.displayName?.trim() || null,
      consentAccepted: values.consentAccepted,
      phoneMasked: result.data.phoneMasked,
      resendAt: resendAtFrom(result.data.retryAfterSeconds),
    });
    router.push(`/masuk/otp?lanjut=${encodeURIComponent(next)}`);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <Field id="phone" label="Nomor HP" hint="Kami akan mengirim kode OTP lewat SMS." error={errors.phone?.message}>
        <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0812 3456 7890" aria-invalid={!!errors.phone} aria-describedby={describedBy('phone', errors.phone?.message, true)} {...register('phone')} />
      </Field>
      <Field id="displayName" label="Nama (opsional)" hint="Hanya terlihat oleh koordinator. Di halaman publik semua pelapor tampil sebagai Warga." error={errors.displayName?.message}>
        <Input id="displayName" autoComplete="name" placeholder="Mis. Budi" aria-describedby={describedBy('displayName', errors.displayName?.message, true)} {...register('displayName')} />
      </Field>
      <div>
        <label className="flex items-start gap-3 text-sm leading-snug">
          <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand" aria-describedby={errors.consentAccepted ? 'consent-error' : undefined} {...register('consentAccepted')} />
          <span>Saya setuju nomor HP disimpan untuk mencegah laporan palsu dan tidak ditampilkan ke publik (UU PDP No. 27/2022). Foto dan teks laporan dianalisis AI.</span>
        </label>
        {errors.consentAccepted && (
          <p id="consent-error" role="alert" className="mt-1.5 text-sm font-medium text-danger-ink">
            {errors.consentAccepted.message}
          </p>
        )}
      </div>
      {formError && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-ink">
          {formError}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? 'Mengirim…' : 'Kirim kode OTP'}
      </Button>
      <p className="text-center text-sm text-muted">
        Sudah punya kode?{' '}
        <Link href={`/masuk/otp?lanjut=${encodeURIComponent(next)}`} className="font-semibold text-brand underline">
          Masukkan kode
        </Link>
      </p>
    </form>
  );
}
