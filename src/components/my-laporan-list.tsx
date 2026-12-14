import { Camera } from 'lucide-react';
import Link from 'next/link';
import { PriorityBadge, StatusBadge } from '@/components/status-badge';
import { Card } from '@/components/ui/card';
import { DAMAGE_TYPE_LABELS } from '@/config/constants';
import type { MyLaporanItem } from '@/domain/types';
import { formatDateId } from '@/lib/labels';

const mergedNote = (item: MyLaporanItem) => (item.wasMerged ? `Digabung dengan ${Math.max(0, item.distinctReporters - 1)} laporan lain` : null);

/** W08 - satu laporan milik warga, bentuknya sama dengan kartu kasus (C02). */
function MyLaporanCard({ item }: { item: MyLaporanItem }) {
  return (
    <Link href={`/laporan/${item.kasusId}`} className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal">
      <Card className="flex gap-4 rounded-2xl p-4 shadow-none transition-shadow hover:shadow-md">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-[13px] font-medium text-muted">
            {item.laporanId} · {formatDateId(item.createdAt)}
          </p>
          <h3 className="font-heading text-base font-bold leading-snug text-forest">{DAMAGE_TYPE_LABELS[item.damageType]}</h3>
          <p className="line-clamp-2 text-sm">{item.description}</p>
          <p className="text-[13px] text-muted">
            Kasus {item.kasusId}
            {mergedNote(item) && ` · ${mergedNote(item)}`}
          </p>
          <div className="mt-auto flex flex-wrap gap-2 pt-1">
            <StatusBadge status={item.kasusStatus} />
            <PriorityBadge priority={item.priorityLabel} />
          </div>
        </div>
        <div className="flex size-[72px] shrink-0 items-center justify-center self-start overflow-hidden rounded-xl bg-[#dce8e1] text-brand md:size-24">
          {item.thumbnailUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL storage bertanda tangan, sama seperti kartu kasus
            <img src={item.thumbnailUrl} alt={`Foto laporan ${item.laporanId}`} className="size-full object-cover" />
          ) : (
            <Camera aria-hidden className="size-7" />
          )}
        </div>
      </Card>
    </Link>
  );
}

export function MyLaporanList({ items }: { items: MyLaporanItem[] }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2 md:gap-4">
      {items.map((item) => (
        <li key={item.laporanId}>
          <MyLaporanCard item={item} />
        </li>
      ))}
    </ul>
  );
}
