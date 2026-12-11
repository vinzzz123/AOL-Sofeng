import { Camera } from 'lucide-react';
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
    <Link href={`/laporan/${kasus.id}`} className="block rounded-3xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
      <Card className="flex gap-3 transition-shadow hover:shadow-md">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-muted">{kasus.id}</p>
          <h3 className="font-heading text-base font-semibold">{DAMAGE_TYPE_LABELS[kasus.damageType]}</h3>
          <p className="text-sm text-muted">{kasus.addressHint ?? 'Lokasi belum dirinci'}</p>
          <div className="my-2 flex flex-wrap gap-1.5">
            <StatusBadge status={kasus.status} />
            <PriorityBadge priority={kasus.priorityLabel} />
          </div>
          <p className="text-sm text-muted">
            {kasus.distinctReporters} laporan · {formatRelativeId(kasus.createdAt)}
          </p>
        </div>
        <div className="flex size-[84px] shrink-0 items-center justify-center self-start overflow-hidden rounded-2xl bg-[#dce8e1] text-muted">
          {kasus.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- ukuran kecil dari storage; next/image menyusul bila domain sudah tetap
            <img src={kasus.thumbnailUrl} alt={`Foto ${DAMAGE_TYPE_LABELS[kasus.damageType]} di ${kasus.addressHint ?? 'lokasi laporan'}`} className="size-full object-cover" />
          ) : (
            <Camera aria-hidden className="size-6" />
          )}
        </div>
      </Card>
    </Link>
  );
}
