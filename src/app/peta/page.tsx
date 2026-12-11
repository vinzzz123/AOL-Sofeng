// [W06] Lihat docs/peta-desain-warga.md
import type { Metadata } from 'next';
import Link from 'next/link';
import { ViewSwitch } from '@/components/kasus/view-switch';
import { PriorityBadge } from '@/components/status-badge';
import { CaseMapLazy } from '@/components/map/case-map-lazy';
import { PRIORITY_COLORS } from '@/components/map/case-map';
import { Card } from '@/components/ui/card';
import { DAMAGE_TYPE_LABELS } from '@/config/constants';
import { loadKasus } from '@/lib/kasus-data';
import { PRIORITY_META } from '@/lib/labels';

export const metadata: Metadata = { title: 'Peta Kasus - LaporRW' };
export const dynamic = 'force-dynamic';

export default async function PetaPage() {
  const { items, source } = await loadKasus({ status: 'active', q: '', sort: 'baru', page: 1 });
  const points = items.map((k) => ({ id: k.id, lat: k.lat, lng: k.lng, priority: k.priorityLabel, title: DAMAGE_TYPE_LABELS[k.damageType] }));
  const byPriority = [...items].sort((a, b) => b.priorityScore - a.priorityScore);

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-6 md:px-8 md:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-[26px] font-extrabold md:text-[32px]">Peta Kasus</h1>
          <p className="mt-1 text-sm text-muted md:text-[15px]">Hanya kasus yang belum selesai. Warna pin menunjukkan prioritas.</p>
        </div>
        <ViewSwitch active="peta" />
      </div>
      {source === 'contoh' && (
        <p role="status" className="mt-4 rounded-xl bg-progress-soft px-4 py-3 text-sm text-progress-ink">
          Menampilkan data contoh karena Supabase belum dikonfigurasi.
        </p>
      )}
      <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1fr_340px]">
        <CaseMapLazy points={points} linkToDetail className="h-[300px] w-full rounded-2xl border border-line md:h-[420px] lg:h-[560px]" />
        <aside className="space-y-4">
          <Card className="rounded-2xl p-4 shadow-none">
            <h2 className="font-heading text-base font-bold">Keterangan warna</h2>
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2 lg:flex-col" aria-label="Keterangan warna">
              {(Object.keys(PRIORITY_META) as (keyof typeof PRIORITY_COLORS)[]).map((p) => (
                <li key={p} className="flex items-center gap-2 text-sm">
                  <span aria-hidden className="size-3.5 rounded-full" style={{ background: PRIORITY_COLORS[p] }} />
                  {PRIORITY_META[p].label}
                </li>
              ))}
            </ul>
          </Card>
          <h2 className="font-heading text-base font-bold">Kasus berjalan</h2>
          <ul className="space-y-2.5">
            {byPriority.map((k) => (
              <li key={k.id}>
                <Link href={`/laporan/${k.id}`} className="block rounded-2xl focus-visible:outline-2 focus-visible:outline-teal">
                  <Card className="flex items-center justify-between gap-3 rounded-2xl p-3.5 shadow-none">
                    <span>
                      <strong>{k.id}</strong> {DAMAGE_TYPE_LABELS[k.damageType]}
                    </span>
                    <PriorityBadge priority={k.priorityLabel} />
                  </Card>
                </Link>
              </li>
            ))}
            {byPriority.length === 0 && <li className="text-sm text-muted">Belum ada kasus yang berjalan.</li>}
          </ul>
        </aside>
      </div>
    </main>
  );
}
