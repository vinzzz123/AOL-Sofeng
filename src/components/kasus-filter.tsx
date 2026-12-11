import Link from 'next/link';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { DAMAGE_TYPES, DAMAGE_TYPE_LABELS } from '@/config/constants';
import { KASUS_STATUSES } from '@/domain/status';
import { PRIORITY_META, STATUS_META } from '@/lib/labels';
import type { ListQuery } from '@/lib/kasus-query';

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="block text-sm font-medium">
    <span className="mb-1.5 block">{label}</span>
    {children}
  </label>
);

/** Form GET biasa: tetap berfungsi tanpa JavaScript dan menjaga filter di URL. */
export function KasusFilter({ query }: { query: ListQuery }) {
  return (
    <form action="/laporan" method="get" className="space-y-4">
      <div className="flex gap-2">
        <Input name="q" defaultValue={query.q} placeholder="Cari ID, mis. KS-0012" aria-label="Cari ID kasus atau laporan" />
        <Button type="submit" size="md" className="shrink-0">
          Cari
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Status">
          <Select name="status" defaultValue={query.status ?? ''}>
            <option value="">Semua status</option>
            <option value="active">Masih berjalan</option>
            {KASUS_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s].label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Jenis kerusakan">
          <Select name="damageType" defaultValue={query.damageType ?? ''}>
            <option value="">Semua jenis</option>
            {DAMAGE_TYPES.map((t) => (
              <option key={t} value={t}>
                {DAMAGE_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Prioritas">
          <Select name="priority" defaultValue={query.priority ?? ''}>
            <option value="">Semua prioritas</option>
            {Object.entries(PRIORITY_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="flex gap-3">
        <Button type="submit" variant="outline" size="sm">
          Terapkan filter
        </Button>
        <Link href="/laporan" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
          Atur ulang
        </Link>
      </div>
    </form>
  );
}
