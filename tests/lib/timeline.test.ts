import { describe, expect, it } from 'vitest';
import { buildDevDetail } from '@/lib/dev-fixtures';
import { buildTimeline } from '@/lib/timeline';

describe('buildTimeline', () => {
  it('menandai langkah yang sudah terjadi dan menambah langkah berikutnya', () => {
    const d = buildDevDetail('KS-0012');
    if (!d) throw new Error('fixture hilang');
    const steps = buildTimeline(d.timeline, d.status);
    expect(steps.filter((s) => s.done).map((s) => s.status)).toEqual(['DILAPORKAN', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DALAM_PENILAIAN', 'DIJADWALKAN']);
    expect(steps.filter((s) => !s.done).map((s) => s.status)).toEqual(['DIKERJAKAN', 'SELESAI']);
  });

  it('kasus selesai tidak punya langkah berikutnya', () => {
    const d = buildDevDetail('KS-0005');
    if (!d) throw new Error('fixture hilang');
    expect(buildTimeline(d.timeline, d.status).every((s) => s.done)).toBe(true);
  });

  it('detail contoh konsisten dengan status', () => {
    expect(buildDevDetail('KS-0019')?.verificationSummary).toBeNull();
    expect(buildDevDetail('KS-0012')?.scheduleSummary).not.toBeNull();
    expect(buildDevDetail('KS-9999')).toBeNull();
  });
});
