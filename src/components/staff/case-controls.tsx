'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { hideEvidenceAction, splitAction } from '@/app/(staf)/koordinator/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function SplitButton({ kasusId, laporanId }: { kasusId: string; laporanId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setError(null);
    setBusy(true);
    const result = await splitAction({ kasusId, laporanId, reason });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    router.refresh();
  }

  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" className="h-11 md:h-10" onClick={() => setOpen(true)} aria-label={`Pisahkan ${laporanId}`}>
        Pisahkan
      </Button>
    );
  }
  return (
    <div className="mt-2 w-full space-y-2">
      <label htmlFor={`alasan-${laporanId}`} className="block text-sm font-medium">
        Alasan memisahkan {laporanId}
      </label>
      <Input id={`alasan-${laporanId}`} value={reason} onChange={(e) => setReason(e.target.value)} />
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-ink">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={submit} disabled={busy}>
          {busy ? 'Memisahkan…' : 'Pisahkan sekarang'}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
          Batal
        </Button>
      </div>
    </div>
  );
}

export function EvidenceToggle({ kasusId, evidenceId, label, hidden }: { kasusId: string; evidenceId: string; label: string; hidden: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setError(null);
    setBusy(true);
    const result = await hideEvidenceAction({ kasusId, evidenceId, hidden: !hidden });
    setBusy(false);
    if (!result.ok) return setError(result.error);
    router.refresh();
  }

  return (
    <div>
      <Button type="button" variant="outline" size="sm" className="h-11 w-full text-[13px] md:h-10" onClick={toggle} disabled={busy} aria-label={`${hidden ? 'Tampilkan' : 'Sembunyikan'} ${label} ${hidden ? 'ke' : 'dari'} publik`}>
        {hidden ? 'Tampilkan ke publik' : 'Sembunyikan dari publik'}
      </Button>
      {error && (
        <p role="alert" className="mt-1 text-sm font-medium text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}
