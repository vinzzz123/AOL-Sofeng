import { RATE_LIMITS } from '@/config/constants';
import type { MyLaporanItem } from '@/domain/types';

export const sortMyRecent = (items: MyLaporanItem[]): MyLaporanItem[] => [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** Sisa jatah laporan dalam jendela 24 jam terakhir (FR-05); server tetap pemegang aturan yang sebenarnya. */
export function remainingReportsToday(items: MyLaporanItem[], now: Date = new Date()): number {
  const since = now.getTime() - RATE_LIMITS.reportWindowMs;
  const used = items.filter((i) => new Date(i.createdAt).getTime() > since).length;
  return Math.max(0, RATE_LIMITS.reportsPerPhonePerDay - used);
}
