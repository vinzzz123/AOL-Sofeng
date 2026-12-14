// [K05] Koreksi Kasus - lihat docs/peta-desain-koordinator.md
import { DuplicateActions } from '@/components/staff/duplicate-actions';
import { isActiveStatus } from '@/domain/status';
import { EvidenceMedia } from '@/components/staff/evidence-media';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CorrectionForm } from '@/components/staff/correction-form';
import { KoordBar } from '@/components/staff/koord-bar';
import { EvidenceToggle, SplitButton } from '@/components/staff/case-controls';
import { PriorityBadge, StatusBadge } from '@/components/status-badge';
import { Badge } from '@/components/ui/badge';
import { DAMAGE_TYPE_LABELS } from '@/config/constants';
import { formatDateTimeId } from '@/lib/labels';
import { getStaffApi } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';

export const metadata: Metadata = { title: 'Koreksi Kasus - LaporRW' };
export const dynamic = 'force-dynamic';

export default async function KoreksiKasusPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireStaff(['koordinator']);
  const { id } = await params;
  const k = await getStaffApi().getCoordinatorKasus(actor, id);
  if (!k) notFound();

  const box = 'flex flex-col gap-2.5 rounded-2xl border border-line bg-white p-4 md:p-5';
  const heading = 'font-heading text-base font-bold text-forest';
  return (
    <>
      <KoordBar back="/antrian" backLabel="Antrian" />
      <main className="mx-auto flex max-w-[1100px] flex-col gap-4 px-4 pb-12 pt-5 md:gap-5 md:px-8 md:pt-8">
        <div className="flex flex-col gap-1">
          <p className="text-[13px] font-medium text-muted">{k.kasusId}</p>
          <h1 className="font-heading text-2xl font-extrabold leading-tight text-forest md:text-[30px]">
            {DAMAGE_TYPE_LABELS[k.damageType]}
            {k.addressHint ? ` di ${k.addressHint}` : ''}
          </h1>
          <div className="mt-2 flex flex-wrap gap-2">
            <StatusBadge status={k.status} />
            <PriorityBadge priority={k.priorityLabel} />
            {k.priorityManual && <Badge tone="info">Prioritas manual</Badge>}
            {k.possibleDuplicateOf && isActiveStatus(k.status) && <Badge tone="progress">Kemungkinan duplikat dari {k.possibleDuplicateOf}</Badge>}
            {k.gpsFlagged && <Badge tone="danger">GPS petugas jauh dari lokasi</Badge>}
          </div>
        </div>

        {k.possibleDuplicateOf && isActiveStatus(k.status) && <DuplicateActions kasusId={k.kasusId} targetId={k.possibleDuplicateOf} />}

        <div className="grid items-start gap-4 md:grid-cols-[1fr_380px] md:gap-5">
          <div className="flex flex-col gap-4">
            <section className="flex flex-col gap-1 rounded-2xl bg-soft p-4">
              <h2 className={heading}>Saran AI (skor {k.priorityScore})</h2>
              <p className="text-sm leading-relaxed">{k.priorityReason ? `${k.priorityReason.replace(/[.!?]+$/, '')}.` : 'Belum ada alasan.'} Ini hanya saran; koreksi Anda tidak akan ditimpa.</p>
            </section>

            <section className={box}>
              <h2 className={heading}>Laporan tergabung ({k.laporan.length})</h2>
              <ul className="flex flex-col gap-2">
                {k.laporan.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm">
                        <strong className="text-forest">{l.id}</strong> · {l.reporterName} · {l.phoneMasked}
                      </p>
                      <p className="text-sm text-muted">{l.description}</p>
                      <p className="text-xs text-muted">{formatDateTimeId(l.createdAt)}</p>
                    </div>
                    {k.laporan.length > 1 && <SplitButton kasusId={k.kasusId} laporanId={l.id} />}
                  </li>
                ))}
              </ul>
              <p className="text-[13px] text-muted">Nomor HP hanya terlihat oleh koordinator.</p>
            </section>

            <section className={box}>
              <h2 className={heading}>Foto bukti</h2>
              <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3">
                {k.evidence.map((e) => (
                  <li key={e.id} className="flex flex-col gap-1.5">
                    <EvidenceMedia item={e} />
                    <p className="text-[13px] text-muted">{e.hidden ? `${e.label} (disembunyikan dari publik)` : e.label}</p>
                    <EvidenceToggle kasusId={k.kasusId} evidenceId={e.id} label={e.label} hidden={e.hidden} />
                  </li>
                ))}
              </ul>
              <p className="text-[13px] text-muted">Sembunyikan foto yang memperlihatkan wajah, plat nomor, atau rumah pribadi.</p>
            </section>

            <section className={box}>
              <h2 className={heading}>Riwayat koreksi</h2>
              {k.history.length === 0 ? (
                <p className="text-sm text-muted">Belum ada koreksi.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {k.history.map((h, i) => (
                    <li key={`${h.at}-${i}`}>
                      <strong>{formatDateTimeId(h.at)}</strong> · {h.by}: {h.what}
                      {h.reason ? ` (alasan: ${h.reason})` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="rounded-[20px] border border-line bg-white p-5">
            <h2 className="mb-4 font-heading text-lg font-bold text-forest">Koreksi</h2>
            <CorrectionForm kasusId={k.kasusId} />
          </div>
        </div>
      </main>
    </>
  );
}
