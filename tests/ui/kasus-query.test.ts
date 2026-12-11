import { describe, expect, it } from 'vitest';
import { DEV_KASUS } from '@/lib/dev-fixtures';
import { filterKasus, isReportIdQuery, matchesId, paginate, parseListQuery, sortRecent } from '@/lib/kasus-query';

describe('parseListQuery', () => {
  it('mengenali urutan terlama dan memakai terbaru sebagai bawaan', () => {
    expect(parseListQuery({ sort: 'lama' }).sort).toBe('lama');
    expect(parseListQuery({ sort: 'apa-saja' }).sort).toBe('baru');
    const ids = (s: 'baru' | 'lama') => sortRecent(DEV_KASUS, s).map((k) => k.id);
    expect(ids('lama')).toEqual([...ids('baru')].reverse());
  });
  it('membuang nilai yang tidak dikenal dan memakai halaman 1 sebagai awal', () => {
    const q = parseListQuery({ status: 'ngawur', damageType: 'jalan_rusak', priority: 'P9', page: '-3' });
    expect(q).toEqual({ status: undefined, damageType: 'jalan_rusak', priority: undefined, q: '', sort: 'baru', page: 1 });
  });

  it('menerima status aktif dan status resmi', () => {
    expect(parseListQuery({ status: 'active' }).status).toBe('active');
    expect(parseListQuery({ status: 'SELESAI' }).status).toBe('SELESAI');
  });
});

describe('daftar kasus', () => {
  const ks19 = DEV_KASUS.find((k) => k.id === 'KS-0019');
  if (!ks19) throw new Error('fixture KS-0019 hilang');

  it('menyaring seperti API: status berjalan tidak memuat SELESAI', () => {
    const q = parseListQuery({ status: 'active' });
    expect(filterKasus(DEV_KASUS, q).some((k) => k.status === 'SELESAI')).toBe(false);
  });

  it('mengurutkan dari yang terbaru', () => {
    const sorted = sortRecent(DEV_KASUS);
    expect(sorted[0]?.id).toBe('KS-0019');
    expect(sorted.at(-1)?.id).toBe('KS-0005');
  });

  it('mencari ID kasus tanpa peka huruf besar dan mengabaikan ID laporan', () => {
    expect(matchesId(ks19, 'ks-0019')).toBe(true);
    expect(matchesId(ks19, 'KS-9999')).toBe(false);
    expect(isReportIdQuery('lp-0045')).toBe(true);
    expect(matchesId(ks19, 'LP-0045')).toBe(true);
  });

  it('membagi halaman dan menjepit halaman di luar batas', () => {
    const r = paginate(DEV_KASUS, 5, 3);
    expect(r.totalPages).toBe(3);
    expect(r.page).toBe(3);
    expect(r.items).toHaveLength(2);
  });
});
