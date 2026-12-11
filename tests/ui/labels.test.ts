import { describe, expect, it } from 'vitest';
import { KASUS_STATUSES } from '@/domain/status';
import { PRIORITY_META, STATUS_META, formatRelativeId } from '@/lib/labels';

describe('labels', () => {
  it('memberi label dan warna untuk semua 8 status', () => {
    for (const status of KASUS_STATUSES) expect(STATUS_META[status].label).toBeTruthy();
    expect(Object.keys(STATUS_META)).toHaveLength(8);
  });

  it('memetakan prioritas P1 sampai P4', () => {
    expect(PRIORITY_META.P1).toEqual({ label: 'P1 Kritis', tone: 'danger' });
    expect(Object.keys(PRIORITY_META)).toEqual(['P1', 'P2', 'P3', 'P4']);
  });

  it('memformat waktu relatif dalam Bahasa Indonesia', () => {
    const now = new Date('2026-12-11T10:00:00Z');
    expect(formatRelativeId('2026-12-11T09:59:30Z', now)).toBe('baru saja');
    expect(formatRelativeId('2026-12-11T08:00:00Z', now)).toBe('2 jam lalu');
    expect(formatRelativeId('2026-12-05T10:00:00Z', now)).toBe('6 hari lalu');
  });
});
