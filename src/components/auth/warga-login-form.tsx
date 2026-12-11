'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Field, describedBy } from '@/components/auth/field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { UserRole } from '@/domain/types';
import { postJson } from '@/lib/api-client';
import { compactPhone, wargaLoginSchema, type WargaLoginValues } from '@/lib/auth-schemas';

interface OtpRequestResponse {
  ok: boolean;
  phoneMasked: string;
  retryAfterSeconds: number;
}
interface VerifyResponse {
  user: { id: string; role: UserRole; displayName: string };
}

export function WargaLoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const {
    register,
    handleSubmit,
    trigger,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<WargaLoginValues>({
    resolver: zodResolver(wargaLoginSchema),
    defaultValues: { phone: '', displayName: '', token: '', consentAccepted: false },
  });

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function requestOtp() {
    setFormError(null);
    if (!(await trigger('phone'))) return;
    setSending(true);
    const result = await postJson<OtpRequestResponse>('/api/auth/otp/request', { phone: compactPhone(getValues('phone')) });
    setSending(false);
    if (!result.ok) {
      if (result.error.retryAfterSeconds) setCooldown(result.error.retryAfterSeconds);
      setFormError(result.error.message);
      return;
    }
    setSent(true);
    setCooldown(result.data.retryAfterSeconds);
  }

  async function onSubmit(values: WargaLoginValues) {
    setFormError(null);
    const result = await postJson<VerifyResponse>('/api/auth/otp/verify', {
      phone: compactPhone(values.phone),
      token: values.token,
      displayName: values.displayName?.trim() || null,
      consentAccepted: values.consentAccepted,
    });
    if (!result.ok) {
      setFormError(result.error.message);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
      <Field id="phone" label="Nomor HP" error={errors.phone?.message}>
        <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0812 3456 7890" aria-invalid={!!errors.phone} aria-describedby={describedBy('phone', errors.phone?.message)} {...register('phone')} />
      </Field>
      <Field id="displayName" label="Nama (opsional)" hint="Kosongkan untuk tampil sebagai Warga" error={errors.displayName?.message}>
        <Input id="displayName" autoComplete="name" placeholder="Kosongkan untuk tampil sebagai Warga" aria-describedby={describedBy('displayName', errors.displayName?.message, 'x')} {...register('displayName')} />
      </Field>
      <Button type="button" size="lg" className="w-full" onClick={requestOtp} disabled={sending || cooldown > 0}>
        {sending ? 'Mengirim…' : sent ? 'Kirim ulang kode' : 'Kirim kode OTP'}
      </Button>
      {sent && cooldown > 0 && (
        <p role="status" className="-mt-2 text-sm text-muted">
          Kirim ulang kode dalam {cooldown} detik
        </p>
      )}

      <Field id="token" label="Kode OTP (6 digit)" error={errors.token?.message}>
        <Input id="token" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="••••••" className="text-center text-xl tracking-[0.5em]" disabled={!sent} aria-invalid={!!errors.token} aria-describedby={describedBy('token', errors.token?.message)} {...register('token')} />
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
      <Button type="submit" size="lg" className="w-full" disabled={!sent || isSubmitting}>
        {isSubmitting ? 'Memeriksa…' : 'Masuk'}
      </Button>
    </form>
  );
}
