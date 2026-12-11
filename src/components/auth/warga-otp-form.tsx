'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { OtpInput } from '@/components/auth/otp-input';
import { Button } from '@/components/ui/button';
import type { UserRole } from '@/domain/types';
import { postJson } from '@/lib/api-client';
import { otpCodeSchema } from '@/lib/auth-schemas';
import { clearLoginFlow, loadLoginFlow, resendAtFrom, saveLoginFlow, type LoginFlow } from '@/lib/login-flow';

interface OtpRequestResponse {
  ok: boolean;
  phoneMasked: string;
  retryAfterSeconds: number;
}
interface VerifyResponse {
  user: { id: string; role: UserRole; displayName: string };
}

/** W03 - langkah 2: kode OTP 6 digit. Data nomor HP dibawa dari halaman /masuk lewat sessionStorage. */
export function WargaOtpForm({ next }: { next: string }) {
  const router = useRouter();
  const [flow, setFlow] = useState<LoginFlow | null>(null);
  const [ready, setReady] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    const saved = loadLoginFlow();
    if (!saved) {
      router.replace(`/masuk?lanjut=${encodeURIComponent(next)}`);
      return;
    }
    // sessionStorage hanya ada di browser, jadi dibaca setelah mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFlow(saved);
    setCooldown(Math.max(0, Math.ceil((saved.resendAt - Date.now()) / 1000)));
    setReady(true);
  }, [router, next]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  async function verify() {
    if (!flow) return;
    setError(null);
    const parsed = otpCodeSchema.safeParse(code);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Kode OTP terdiri dari 6 digit');
      return;
    }
    setBusy(true);
    const result = await postJson<VerifyResponse>('/api/auth/otp/verify', {
      phone: flow.phone,
      token: parsed.data,
      displayName: flow.displayName,
      consentAccepted: flow.consentAccepted,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    clearLoginFlow();
    router.replace(next);
    router.refresh();
  }

  async function resend() {
    if (!flow) return;
    setError(null);
    setBusy(true);
    const result = await postJson<OtpRequestResponse>('/api/auth/otp/request', { phone: flow.phone });
    setBusy(false);
    if (!result.ok) {
      if (result.error.retryAfterSeconds) setCooldown(result.error.retryAfterSeconds);
      setError(result.error.message);
      return;
    }
    const updated = { ...flow, phoneMasked: result.data.phoneMasked, resendAt: resendAtFrom(result.data.retryAfterSeconds) };
    saveLoginFlow(updated);
    setFlow(updated);
    setCooldown(result.data.retryAfterSeconds);
    setCode('');
  }

  if (!ready || !flow) return <p role="status" className="text-sm text-muted">Memuat…</p>;

  const mm = String(Math.floor(cooldown / 60)).padStart(2, '0');
  const ss = String(cooldown % 60).padStart(2, '0');

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void verify();
      }}
      noValidate
      className="space-y-5"
    >
      <p className="text-[15px] leading-relaxed">
        Masukkan 6 digit kode yang dikirim ke <strong className="text-forest">{flow.phoneMasked}</strong>.
      </p>
      <OtpInput value={code} onChange={setCode} invalid={!!error} describedById={error ? 'otp-error' : undefined} />
      {error && (
        <p id="otp-error" role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-danger-ink">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" disabled={busy || code.length < 6}>
        {busy ? 'Memeriksa…' : 'Masuk'}
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <Link href={`/masuk?lanjut=${encodeURIComponent(next)}`} className="inline-flex h-11 items-center font-semibold text-brand underline">
          Ganti nomor
        </Link>
        {cooldown > 0 ? (
          <span role="status" className="text-muted">
            Kirim ulang kode dalam {mm}:{ss}
          </span>
        ) : (
          <button type="button" onClick={resend} disabled={busy} className="inline-flex h-11 items-center font-semibold text-brand underline disabled:opacity-50">
            Kirim ulang kode
          </button>
        )}
      </div>
    </form>
  );
}
