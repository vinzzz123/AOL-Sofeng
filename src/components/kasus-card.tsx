// [C02] Lihat docs/peta-desain-warga.md
import { Camera, MapPin } from 'lucide-react';
import Link from 'next/link';
import { PriorityBadge, StatusBadge } from '@/components/status-badge';
import { Card } from '@/components/ui/card';
import { DAMAGE_TYPE_LABELS } from '@/config/constants';
import type { PublicKasusSummary } from '@/domain/types';
import { formatRelativeId } from '@/lib/labels';

/** thumbnailUrl belum ada di GET /api/kasus; kolom ini diminta ke backend. Tanpa itu, kotak foto tampil kosong. */
export type KasusCardData = PublicKasusSummary & { thumbnailUrl?: string | null };

export function KasusCard({ kasus }: { kasus: KasusCardData }) {
  return (
    <Link href={`/laporan/${kasus.id}`} className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
      <Card className="flex gap-4 rounded-2xl p-4 shadow-none transition-shadow hover:shadow-md">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-[13px] font-medium text-muted">
            {kasus.id} · {formatRelativeId(kasus.createdAt)}
            {kasus.distinctReporters > 1 && ` · ${kasus.distinctReporters} laporan`}
          </p>
          <h3 className="font-heading text-base font-bold leading-snug text-forest">{DAMAGE_TYPE_LABELS[kasus.damageType]}</h3>
          <p className="flex items-center gap-1.5 text-sm">
            <MapPin aria-hidden className="size-4 shrink-0 text-brand" />
            <span>{kasus.addressHint ?? 'Lokasi belum dirinci'}</span>
          </p>
          <div className="mt-auto flex flex-wrap gap-2 pt-1">
            <StatusBadge status={kasus.status} />
            <PriorityBadge priority={kasus.priorityLabel} />
          </div>
        </div>
        <div className="flex size-[72px] shrink-0 items-center justify-center self-start overflow-hidden rounded-xl bg-[#dce8e1] text-brand md:size-24">
          {kasus.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- ukuran kecil dari storage; next/image menyusul bila domain sudah tetap
            <img src={kasus.thumbnailUrl} alt={`Foto ${DAMAGE_TYPE_LABELS[kasus.damageType]} di ${kasus.addressHint ?? 'lokasi laporan'}`} className="size-full object-cover" />
          ) : (
            <Camera aria-hidden className="size-7" />
          )}
        </div>
      </Card>
    </Link>
  );
}
