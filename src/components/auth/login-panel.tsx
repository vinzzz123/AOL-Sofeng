// [C03] Lihat docs/peta-desain-warga.md
'use client';

import { useState, type KeyboardEvent } from 'react';
import { StaffLoginForm } from '@/components/auth/staff-login-form';
import { WargaOtpForm } from '@/components/auth/warga-otp-form';
import { WargaPhoneForm } from '@/components/auth/warga-phone-form';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type Tab = 'warga' | 'staf';
const TABS: { id: Tab; label: string }[] = [
  { id: 'warga', label: 'Warga' },
  { id: 'staf', label: 'Staf' },
];

/** W02 (step "phone") dan W03 (step "otp"). Tab Staf selalu memakai form email. */
export function LoginPanel({ next, initialTab, step = 'phone' }: { next: string; initialTab: Tab; step?: 'phone' | 'otp' }) {
  const [tab, setTab] = useState<Tab>(initialTab);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const target: Tab = tab === 'warga' ? 'staf' : 'warga';
    setTab(target);
    document.getElementById(`tab-${target}`)?.focus();
  }

  return (
    <Card className="p-6 md:p-9">
      <div role="tablist" aria-label="Jenis akun" onKeyDown={onKeyDown} className="mb-6 flex gap-1 rounded-2xl bg-soft p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            id={`tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            className={cn('h-11 flex-1 rounded-xl text-sm font-semibold focus-visible:outline-2 focus-visible:outline-teal', tab === t.id ? 'bg-brand text-white' : 'text-forest')}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div id="panel-warga" role="tabpanel" aria-labelledby="tab-warga" hidden={tab !== 'warga'}>
        <h1 className="font-heading text-2xl font-bold">{step === 'otp' ? 'Masukkan kode OTP' : 'Masuk untuk membuat laporan'}</h1>
        <p className="mb-6 mt-1.5 text-sm text-muted">{step === 'otp' ? 'Kode berlaku sebentar. Periksa SMS di HP Anda.' : 'Kami kirim kode OTP ke nomor HP Anda. Akun dibuat otomatis saat pertama masuk.'}</p>
        {step === 'otp' ? <WargaOtpForm next={next} /> : <WargaPhoneForm next={next} />}
      </div>
      <div id="panel-staf" role="tabpanel" aria-labelledby="tab-staf" hidden={tab !== 'staf'}>
        <h1 className="font-heading text-2xl font-bold">Masuk Staf</h1>
        <p className="mb-6 mt-1.5 text-sm text-muted">Untuk petugas dan koordinator.</p>
        <StaffLoginForm />
      </div>
    </Card>
  );
}
