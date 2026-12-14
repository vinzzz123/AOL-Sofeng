'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { dismissDuplicateAction, mergeDuplicateAction } from '@/app/(staf)/koordinator/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Choice = 'gabung' | 'bukan';

/** Keputusan koordinator atas kasus yang ditandai AI sebagai kemungkinan duplikat (FR-44, FR-65). */
export function DuplicateActions({ kasusId, targetId }: { kasusId: string; targetId: string }) {
  const router = useRouter();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function choose(next: Choice | null) {
    setChoice(next);
    setError(null);
  }

  async function submit() {
    setError(null);
    setBusy(true);
    if (choice === 'gabung') {
      const result = await mergeDuplicateAction({ kasusId, reason });
      setBusy(false);
      if (!result.ok) return setError(result.error);
      router.push(`/kasus/${result.data.targetKasusId}`);
    } else {
      const result = await dismissDuplicateAction({ kasusId, reason });
      setBusy(false);
      if (!result.ok) return setError(result.error);
    }
    router.refresh();
  }

  return (
    <section aria-labelledby="duplikat-title" className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 md:p-5">
      <h2 id="duplikat-title" className="font-heading text-base font-bold text-forest md:text-[17px]">
        Apakah sama dengan {targetId}?
      </h2>
      <p className="text-sm">
        AI menandai kasus ini mirip.{' '}
        <Link href={`/kasus/${targetId}`} className="font-semibold text-brand underline">
          Lihat {targetId}
        </Link>{' '}
        untuk membandingkan.
      </p>
      {!choice ? (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" className="h-11 md:h-10" onClick={() => choose('gabung')}>
            Gabungkan
          </Button>
          <Button type="button" variant="outline" size="sm" className="h-11 md:h-10" onClick={() => choose('bukan')}>
            Bukan duplikat
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {choice === 'gabung' && (
            <p className="text-sm text-muted">
              Semua laporan di {kasusId} pindah ke {targetId}, dan {kasusId} ditutup.
            </p>
          )}
          <label htmlFor="alasan-duplikat" className="text-sm font-medium">
            Alasan (wajib)
          </label>
          <Input id="alasan-duplikat" value={reason} onChange={(e) => setReason(e.target.value)} />
          {error && (
            <p role="alert" className="text-sm font-medium text-danger-ink">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" className="h-11 md:h-10" onClick={submit} disabled={busy}>
              {busy ? 'Menyimpan…' : choice === 'gabung' ? `Gabungkan ke ${targetId}` : 'Tandai bukan duplikat'}
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-11 md:h-10" onClick={() => choose(null)} disabled={busy}>
              Batal
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
