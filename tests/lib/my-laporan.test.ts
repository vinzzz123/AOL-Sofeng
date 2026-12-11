import { describe, expect, it } from 'vitest';
import { DEV_MY_LAPORAN } from '@/lib/dev-fixtures';
import { formatDateId } from '@/lib/labels';
import { filterMyByGroup, parseMyGroup, remainingReportsToday, sortMyRecent } from '@/lib/my-laporan';

describe('Laporan Saya', () => {
  it('mengurutkan dari yang terbaru', () => {
    expect(sortMyRecent(DEV_MY_LAPORAN).map((i) => i.laporanId)).toEqual(['LP-0052', 'LP-0045', 'LP-0031', 'LP-0020']);
  });

  it('menghitung sisa jatah 5 laporan per 24 jam', () => {
    const now = new Date('2026-12-11T10:00:00Z');
    expect(remainingReportsToday(DEV_MY_LAPORAN, now)).toBe(4);
    expect(remainingReportsToday([], now)).toBe(5);
    const many = Array.from({ length: 6 }, (_, i) => ({ ...DEV_MY_LAPORAN[0]!, laporanId: `LP-${i}`, createdAt: '2026-12-11T09:00:00Z' }));
    expect(remainingReportsToday(many, now)).toBe(0);
  });

  it('memformat tanggal pendek Bahasa Indonesia', () => {
    expect(formatDateId('2026-12-04T08:12:00.000Z')).toMatch(/^4 Des/);
  });

  it('menyaring berdasarkan kelompok status dan menolak nilai tak dikenal', () => {
    expect(parseMyGroup('ngawur')).toBe('semua');
    expect(filterMyByGroup(DEV_MY_LAPORAN, 'semua')).toHaveLength(DEV_MY_LAPORAN.length);
    const selesai = filterMyByGroup(DEV_MY_LAPORAN, 'selesai');
    expect(selesai.every((i) => i.kasusStatus === 'SELESAI')).toBe(true);
  });
});
