import { RATE_LIMITS } from '@/config/constants';
import type { KasusStatus, MyLaporanItem } from '@/domain/types';

export const sortMyRecent = (items: MyLaporanItem[]): MyLaporanItem[] => [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** Sisa jatah laporan dalam jendela 24 jam terakhir (FR-05); server tetap pemegang aturan yang sebenarnya. */
export function remainingReportsToday(items: MyLaporanItem[], now: Date = new Date()): number {
  const since = now.getTime() - RATE_LIMITS.reportWindowMs;
  const used = items.filter((i) => new Date(i.createdAt).getTime() > since).length;
  return Math.max(0, RATE_LIMITS.reportsPerPhonePerDay - used);
}

/** Kelompok status untuk chip filter di Laporan Saya (W08). */
export const MY_STATUS_GROUPS = [
  { id: 'semua', label: 'Semua', statuses: null },
  { id: 'menunggu', label: 'Menunggu verifikasi', statuses: ['DILAPORKAN', 'MENUNGGU_VERIFIKASI'] },
  { id: 'proses', label: 'Dalam proses', statuses: ['TERVERIFIKASI', 'DALAM_PENILAIAN', 'DIJADWALKAN', 'DIKERJAKAN'] },
  { id: 'selesai', label: 'Selesai', statuses: ['SELESAI'] },
  { id: 'ditolak', label: 'Ditolak', statuses: ['DITOLAK'] },
] as const satisfies readonly { id: string; label: string; statuses: readonly KasusStatus[] | null }[];

export type MyStatusGroupId = (typeof MY_STATUS_GROUPS)[number]['id'];

export const parseMyGroup = (raw: string | undefined): MyStatusGroupId => MY_STATUS_GROUPS.find((g) => g.id === raw)?.id ?? 'semua';

export function filterMyByGroup(items: MyLaporanItem[], group: MyStatusGroupId): MyLaporanItem[] {
  const statuses = MY_STATUS_GROUPS.find((g) => g.id === group)?.statuses as readonly KasusStatus[] | null | undefined;
  return statuses ? items.filter((i) => statuses.includes(i.kasusStatus)) : items;
}
