import { DAMAGE_TYPES, type DamageType } from '@/config/constants';
import { KASUS_STATUSES } from '@/domain/status';
import type { KasusStatus, PriorityLabel, PublicKasusSummary } from '@/domain/types';

export const PAGE_SIZE = 9;
const PRIORITIES: readonly PriorityLabel[] = ['P1', 'P2', 'P3', 'P4'];

export interface ListQuery {
  status?: KasusStatus | 'active';
  damageType?: DamageType;
  priority?: PriorityLabel;
  q: string;
  sort: 'baru' | 'lama';
  page: number;
}

type RawParams = Record<string, string | string[] | undefined>;

const firstValue = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Mengubah query string halaman menjadi filter yang sudah divalidasi; nilai tak dikenal dibuang. */
export function parseListQuery(raw: RawParams): ListQuery {
  const status = firstValue(raw.status);
  const damageType = firstValue(raw.damageType);
  const priority = firstValue(raw.priority);
  const page = Number.parseInt(firstValue(raw.page) ?? '1', 10);
  return {
    status: status === 'active' || KASUS_STATUSES.includes(status as KasusStatus) ? (status as ListQuery['status']) : undefined,
    damageType: DAMAGE_TYPES.includes(damageType as DamageType) ? (damageType as DamageType) : undefined,
    priority: PRIORITIES.includes(priority as PriorityLabel) ? (priority as PriorityLabel) : undefined,
    q: (firstValue(raw.q) ?? '').trim().slice(0, 40),
    sort: firstValue(raw.sort) === 'lama' ? 'lama' : 'baru',
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

const ACTIVE = new Set<KasusStatus>(KASUS_STATUSES.filter((s) => s !== 'SELESAI' && s !== 'DITOLAK'));

/** Filter yang sama dengan GET /api/kasus; dipakai untuk data contoh saat Supabase belum dikonfigurasi. */
export function filterKasus(items: PublicKasusSummary[], query: ListQuery): PublicKasusSummary[] {
  return items.filter((k) => {
    if (query.status === 'active' && !ACTIVE.has(k.status)) return false;
    if (query.status && query.status !== 'active' && k.status !== query.status) return false;
    if (query.damageType && k.damageType !== query.damageType) return false;
    if (query.priority && k.priorityLabel !== query.priority) return false;
    return true;
  });
}

export const isReportIdQuery = (q: string) => /^LP-/i.test(q);

/** Pencarian ID kasus (KS-...). ID laporan (LP-...) belum didukung API publik. */
export function matchesId(item: PublicKasusSummary, q: string): boolean {
  if (!q || isReportIdQuery(q)) return true;
  return item.id.toLowerCase().includes(q.toLowerCase());
}

export function sortRecent(items: PublicKasusSummary[], sort: ListQuery['sort'] = 'baru'): PublicKasusSummary[] {
  const dir = sort === 'lama' ? -1 : 1;
  return [...items].sort((a, b) => dir * b.createdAt.localeCompare(a.createdAt));
}

export function paginate<T>(items: T[], page: number, size = PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, totalPages);
  return { items: items.slice((current - 1) * size, current * size), page: current, totalPages, total: items.length };
}
