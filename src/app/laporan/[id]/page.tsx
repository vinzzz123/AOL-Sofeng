// [W05] Lihat docs/peta-desain-warga.md
import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EvidenceGallery } from '@/components/kasus/evidence-gallery';
import { StatusTimeline } from '@/components/kasus/status-timeline';
import { CaseMapLazy } from '@/components/map/case-map-lazy';
import { PriorityBadge, StatusBadge } from '@/components/status-badge';
import { Card } from '@/components/ui/card';
import { DAMAGE_TYPE_LABELS, SEVERITY_SCALE } from '@/config/constants';
import { loadKasusDetail } from '@/lib/kasus-detail-data';
import { PRIORITY_META, formatDateId, formatDateTimeId } from '@/lib/labels';

export const dynamic = 'force-dynamic';
type Params = Promise<{ id: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id } = await params;
  return { title: `${id} - LaporRW` };
}

export default async function KasusDetailPage({ params }: { params: Params }) {
  const { id } = await params;
  if (!/^KS-\d{4,}$/.test(id)) notFound();
  const { detail, source } = await loadKasusDetail(id);
  if (!detail) notFound();

  const title = `${DAMAGE_TYPE_LABELS[detail.damageType]}${detail.addressHint ? ` di ${detail.addressHint}` : ''}`;
  const v = detail.verificationSummary;
  const a = detail.assessmentSummary;
  const s = detail.scheduleSummary;

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-4 md:px-8 md:py-6">
      <Link href="/laporan" className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-brand-dark">
        <ArrowLeft aria-hidden className="size-4" /> Semua Laporan
      </Link>
      <p className="mt-3 text-[13px] font-medium text-muted md:text-sm">
        {detail.id} · Dilaporkan {formatDateId(detail.createdAt)}
      </p>
      <h1 className="mt-1 font-heading text-2xl font-extrabold leading-tight md:text-[32px]">{title}</h1>
      <div className="mb-6 mt-3 flex flex-wrap gap-2">
        <StatusBadge status={detail.status} />
        <PriorityBadge priority={detail.priorityLabel} />
      </div>
      {source === 'contoh' && (
        <p role="status" className="mb-6 rounded-xl bg-progress-soft px-4 py-3 text-sm text-progress-ink">
          Menampilkan data contoh karena Supabase belum dikonfigurasi.
        </p>
      )}
      {detail.status === 'DITOLAK' && detail.rejectedReason && (
        <p role="status" className="mb-6 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger-ink">
          Kasus ditolak: {detail.rejectedReason}
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <Card className="rounded-2xl p-4 shadow-none md:p-5">
            <h2 className="mb-3 font-heading text-[17px] font-bold md:text-lg">Bukti foto</h2>
            <EvidenceGallery items={detail.evidence} label={`Bukti ${detail.id}`} />
          </Card>

          <Card>
            <h2 className="font-heading text-lg font-semibold">Laporan warga ({detail.reports.length})</h2>
            <ul className="mt-2 divide-y divide-line">
              {detail.reports.map((r) => (
                <li key={r.id} className="py-3">
                  <p>
                    <strong className="text-forest">{r.id}</strong> · {r.reporterName}
                  </p>
                  <p className="text-sm text-muted">{r.description}</p>
                  <p className="text-xs text-muted">{formatDateTimeId(r.createdAt)}</p>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-muted">Nomor HP pelapor tidak ditampilkan.</p>
          </Card>

          <Card className="rounded-2xl p-4 shadow-none md:p-5">
            <h2 className="mb-3 font-heading text-[17px] font-bold md:text-lg">Lokasi</h2>
            <CaseMapLazy points={[{ id: detail.id, lat: detail.lat, lng: detail.lng, priority: detail.priorityLabel, title: title }]} className="h-[200px] w-full rounded-2xl md:h-[240px]" />
            {detail.addressHint && <p className="mt-3 text-sm">{detail.addressHint}</p>}
          </Card>
        </div>

        <aside className="space-y-5">
          <StatusTimeline events={detail.timeline} current={detail.status} />

          <Card className="rounded-2xl p-4 shadow-none md:p-5">
            <h2 className="font-heading text-[17px] font-bold md:text-lg">Informasi</h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-sm">
              <dt className="text-muted">Jenis</dt>
              <dd className="font-semibold text-forest">{DAMAGE_TYPE_LABELS[detail.damageType]}</dd>
              <dt className="text-muted">Prioritas</dt>
              <dd className="font-semibold text-forest">{PRIORITY_META[detail.priorityLabel].label}</dd>
              <dt className="text-muted">Pelapor</dt>
              <dd className="font-semibold text-forest">{detail.distinctReporters} warga berbeda</dd>
            </dl>
          </Card>

          {(v || a || s) && (
            <Card>
              <h2 className="font-heading text-lg font-semibold">Ringkasan penilaian</h2>
              <p className="mt-1 text-sm leading-relaxed text-muted">
                {v?.severity && (
                  <>
                    Keparahan: {SEVERITY_SCALE[v.severity].label} (diverifikasi petugas)
                    <br />
                  </>
                )}
                {(a?.estimatedDurationHours ?? v?.estimatedDurationHours) != null && (
                  <>
                    Perkiraan durasi: {a?.estimatedDurationHours ?? v?.estimatedDurationHours} jam
                    <br />
                  </>
                )}
                {a && (
                  <>
                    Bahan: {a.materialsNeeded}
                    <br />
                    Jumlah petugas: {a.crewSizeNeeded}
                    <br />
                  </>
                )}
                {s && <>Jadwal: {formatDateTimeId(s.scheduledStart)} - {formatDateTimeId(s.scheduledEnd)}</>}
              </p>
              <p className="mt-2 text-sm text-muted">Perkiraan biaya hanya terlihat petugas.</p>
            </Card>
          )}

          <Card>
            <h2 className="font-heading text-lg font-semibold">Saran AI</h2>
            <p className="mt-1 text-sm text-muted">
              Prioritas {detail.priorityLabel} (skor {detail.priorityScore}).{detail.priorityReason ? ` ${detail.priorityReason}.` : ''} Petugas dapat mengubahnya.
            </p>
          </Card>
        </aside>
      </div>
    </main>
  );
}
