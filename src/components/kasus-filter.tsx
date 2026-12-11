import Link from 'next/link';
import { AutoSubmitSelect } from '@/components/auto-submit-select';
import { Input } from '@/components/ui/input';
import { buttonVariants } from '@/components/ui/button';
import { DAMAGE_TYPES, DAMAGE_TYPE_LABELS } from '@/config/constants';
import { KASUS_STATUSES } from '@/domain/status';
import { PRIORITY_META, STATUS_META } from '@/lib/labels';
import type { ListQuery } from '@/lib/kasus-query';
import { cn } from '@/lib/utils';

/** W04 - kolom cari ID, lalu filter Urutkan / Status / Jenis / Prioritas. Form GET: filter tetap di URL dan tetap jalan tanpa JavaScript. */
export function KasusFilter({ query }: { query: ListQuery }) {
  const hasFilter = !!(query.q || query.status || query.damageType || query.priority || query.sort !== 'baru');
  return (
    <form action="/laporan" method="get" role="search" className="space-y-3">
      <div className="flex gap-2 md:gap-3">
        <Input name="q" type="search" defaultValue={query.q} placeholder="Cari ID, mis. KS-0012" aria-label="Cari ID kasus atau laporan" maxLength={40} />
        <button type="submit" className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'shrink-0 text-base')}>
          Cari
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
        <AutoSubmitSelect name="sort" aria-label="Urutkan" defaultValue={query.sort}>
          <option value="baru">Terbaru</option>
          <option value="lama">Terlama</option>
        </AutoSubmitSelect>
        <AutoSubmitSelect name="status" aria-label="Status" defaultValue={query.status ?? ''}>
          <option value="">Semua status</option>
          <option value="active">Masih berjalan</option>
          {KASUS_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_META[s].label}
            </option>
          ))}
        </AutoSubmitSelect>
        <AutoSubmitSelect name="damageType" aria-label="Jenis kerusakan" defaultValue={query.damageType ?? ''}>
          <option value="">Semua jenis</option>
          {DAMAGE_TYPES.map((t) => (
            <option key={t} value={t}>
              {DAMAGE_TYPE_LABELS[t]}
            </option>
          ))}
        </AutoSubmitSelect>
        <AutoSubmitSelect name="priority" aria-label="Prioritas" defaultValue={query.priority ?? ''}>
          <option value="">Semua prioritas</option>
          {Object.entries(PRIORITY_META).map(([key, meta]) => (
            <option key={key} value={key}>
              {meta.label}
            </option>
          ))}
        </AutoSubmitSelect>
      </div>
      <div className="flex items-center gap-4">
        <noscript>
          <button type="submit" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
            Terapkan filter
          </button>
        </noscript>
        {hasFilter && (
          <Link href="/laporan" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-dark underline">
            Atur ulang filter
          </Link>
        )}
      </div>
    </form>
  );
}
