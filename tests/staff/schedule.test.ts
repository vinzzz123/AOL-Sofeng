import { describe, expect, it } from 'vitest';
import { isValidDateKey, jakartaDate, jakartaParts, validateSlot, type Slot } from '@/lib/staff/schedule';

const at = (day: string, hour: number) => jakartaDate(day, hour);
// 2026-12-14 adalah hari Senin, 2026-12-13 hari Minggu.
const MON = '2026-12-14';
const SUN = '2026-12-13';
const existing: Slot[] = [{ kasusId: 'KS-0017', workerId: 'dev-petugas-1', start: at(MON, 8), end: at(MON, 12) }];
const base = { durationHours: 3, crewSize: 1 as const, workerIds: ['dev-petugas-1'], existing };

describe('waktu WIB', () => {
  it('bolak-balik antara tanggal WIB dan UTC', () => {
    expect(jakartaDate(MON, 8).toISOString()).toBe('2026-12-14T01:00:00.000Z');
    expect(jakartaParts(jakartaDate(MON, 8))).toMatchObject({ dateKey: MON, hour: 8, weekday: 1 });
  });
});

describe('validateSlot', () => {
  it('menerima jadwal dalam jam kerja tanpa bentrok', () => {
    expect(validateSlot({ ...base, start: at(MON, 13) }).ok).toBe(true);
    expect(validateSlot({ ...base, start: at(MON, 12) }).ok).toBe(true); // tepat setelah jadwal lain
  });
  it('menolak yang bentrok dan menyebut siapa yang sudah terisi', () => {
    const r = validateSlot({ ...base, start: at(MON, 10) });
    expect(r).toEqual({ ok: false, error: 'Petugas 1 sudah ada jadwal KS-0017 pada jam itu' });
  });
  it('petugas lain boleh pada jam yang sama', () => {
    expect(validateSlot({ ...base, workerIds: ['dev-petugas-2'], start: at(MON, 9) }).ok).toBe(true);
  });
  it('pekerjaan 2 petugas butuh keduanya bebas', () => {
    const two = { ...base, crewSize: 2 as const, workerIds: ['dev-petugas-1', 'dev-petugas-2'] };
    expect(validateSlot({ ...two, start: at(MON, 9) }).ok).toBe(false);
    expect(validateSlot({ ...two, start: at(MON, 13) }).ok).toBe(true);
    expect(validateSlot({ ...two, workerIds: ['dev-petugas-1'], start: at(MON, 13) }).ok).toBe(false);
  });
  it('menolak di luar jam kerja, hari Minggu, dan durasi lebih dari satu hari kerja', () => {
    expect(validateSlot({ ...base, start: at(MON, 7) }).ok).toBe(false);
    expect(validateSlot({ ...base, start: at(MON, 15) }).ok).toBe(false); // 15-18 melewati 17.00
    expect(validateSlot({ ...base, start: at(SUN, 9) })).toEqual({ ok: false, error: 'Hari itu bukan hari kerja' });
    expect(validateSlot({ ...base, durationHours: 10, start: at(MON, 8) }).ok).toBe(false);
  });
  it('isValidDateKey menolak tanggal kalender palsu atau format salah', () => {
    expect(isValidDateKey('2026-12-14')).toBe(true);
    expect(isValidDateKey('2024-02-29')).toBe(true);
    expect(isValidDateKey('2026-02-29')).toBe(false);
    expect(isValidDateKey('2026-02-30')).toBe(false);
    expect(isValidDateKey('2026-99-99')).toBe(false);
    expect(isValidDateKey('14-12-2026')).toBe(false);
  });
});
