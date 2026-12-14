import { Camera } from 'lucide-react';
import type { CaseEvidence } from '@/lib/staff/types';

/** Satu foto atau video bukti di layar staf. Foto bisa diketuk untuk dibuka ukuran penuh. */
export function EvidenceMedia({ item }: { item: CaseEvidence }) {
  const frame = 'aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#dce8e1]';
  if (!item.url) {
    return (
      <div className={`${frame} flex flex-col items-center justify-center gap-1 px-2 text-center text-sm text-muted`}>
        <Camera aria-hidden className="size-5" /> Berkas tidak tersedia
      </div>
    );
  }
  if (item.mediaKind === 'video') {
    return <video src={item.url} controls preload="metadata" className={`${frame} object-contain`} aria-label={item.label} />;
  }
  return (
    <a href={item.url} target="_blank" rel="noreferrer" className={`${frame} block`} aria-label={`Buka ${item.label} ukuran penuh`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- URL bertanda tangan dari storage, domain belum tetap */}
      <img src={item.url} alt={item.label} className="size-full object-cover" />
    </a>
  );
}

/** Daftar bukti di halaman tugas petugas. */
export function TaskEvidence({ items }: { items: CaseEvidence[] }) {
  return (
    <section className="mb-4 flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 md:mb-5 md:p-5">
      <h2 className="font-heading text-base font-bold text-forest md:text-[17px]">Foto bukti</h2>
      {items.length === 0 ? (
        <p className="text-sm text-muted">Belum ada foto untuk kasus ini.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {items.map((item) => (
            <li key={item.id} className="flex flex-col gap-1.5">
              <EvidenceMedia item={item} />
              <p className="text-[13px] text-muted">{item.label}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
