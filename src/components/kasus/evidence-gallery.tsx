import { Camera } from 'lucide-react';
import type { PublicBuktiItem } from '@/domain/types';

export function EvidenceGallery({ items, label }: { items: PublicBuktiItem[]; label: string }) {
  if (items.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center gap-2 rounded-xl bg-[#dce8e1] text-sm text-muted">
        <Camera aria-hidden className="size-5" /> Belum ada foto yang ditampilkan
      </div>
    );
  }
  return (
    <ul className="grid grid-cols-3 gap-2 md:gap-3">
      {items.map((item, i) => (
        <li key={item.id} className="overflow-hidden rounded-xl bg-[#dce8e1]">
          {item.mediaKind === 'video' ? (
            <video src={item.url} controls preload="metadata" className="aspect-[4/3] w-full object-cover" aria-label={`${label}, video ${i + 1}`} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- URL bertanda tangan dari storage, domain belum tetap
            <img src={item.url} alt={`${label}, foto ${i + 1}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
          )}
        </li>
      ))}
    </ul>
  );
}
