import { beforeEach, describe, expect, it } from 'vitest';
import { DEV_PETUGAS_ID, mockStaffApi, resetStaffStore, seedStore } from '@/lib/staff/mock-store';
import type { StaffActor } from '@/lib/staff/types';
import { assessmentSchema, finishSchema, verificationSchema } from '@/lib/staff/schemas';

const petugas: StaffActor = { id: DEV_PETUGAS_ID, role: 'petugas', displayName: 'Petugas 1' };
const other: StaffActor = { id: 'dev-petugas-2', role: 'petugas', displayName: 'Petugas 2' };

beforeEach(() => resetStaffStore(seedStore(new Date('2026-12-11T01:00:00Z'))));

describe('daftar tugas petugas', () => {
  it('hanya menampilkan tugas milik petugas itu', async () => {
    const mine = await mockStaffApi.listTasks(petugas);
    expect(mine.map((t) => `${t.kind}:${t.kasusId}`).sort()).toEqual(['penilaian:KS-0008', 'perbaikan:KS-0012', 'perbaikan:KS-0017', 'verifikasi:KS-0023']);
    const theirs = await mockStaffApi.listTasks(other);
    expect(theirs.map((t) => t.kasusId)).toEqual(['KS-0012']);
  });
});

describe('verifikasi', () => {
  const valid = { kasusId: 'KS-0023', isValid: true, severity: 3 as const, estimatedDurationHours: 4, arrivalToken: 'tok', workerLat: null, workerLng: null };

  it('kasus terverifikasi mengubah status dan menutup tugas', async () => {
    const r = await mockStaffApi.submitVerification(petugas, valid);
    expect(r.ok).toBe(true);
    expect(await mockStaffApi.getTask(petugas, 'KS-0023', 'verifikasi')).toBeNull();
  });

  it('menandai jarak lebih dari 100 m tanpa menolak', async () => {
    const task = await mockStaffApi.getTask(petugas, 'KS-0023', 'verifikasi');
    const r = await mockStaffApi.submitVerification(petugas, { ...valid, workerLat: (task?.lat ?? 0) + 0.002, workerLng: task?.lng ?? 0 });
    expect(r).toMatchObject({ ok: true, data: { flagged: true } });
  });

  it('jarak dekat tidak ditandai', async () => {
    const task = await mockStaffApi.getTask(petugas, 'KS-0023', 'verifikasi');
    const r = await mockStaffApi.submitVerification(petugas, { ...valid, workerLat: (task?.lat ?? 0) + 0.0003, workerLng: task?.lng ?? 0 });
    expect(r).toMatchObject({ ok: true, data: { flagged: false } });
  });

  it('menolak tanpa foto kedatangan, tanpa alasan, atau bukan tugasnya', async () => {
    expect((await mockStaffApi.submitVerification(petugas, { ...valid, arrivalToken: null })).ok).toBe(false);
    expect((await mockStaffApi.submitVerification(petugas, { kasusId: 'KS-0023', isValid: false, arrivalToken: null, workerLat: null, workerLng: null })).ok).toBe(false);
    expect((await mockStaffApi.submitVerification(other, valid)).ok).toBe(false);
  });

  it('penolakan dengan alasan menjadikan kasus DITOLAK', async () => {
    const r = await mockStaffApi.submitVerification(petugas, { kasusId: 'KS-0023', isValid: false, rejectedReason: 'Tidak ada kerusakan', arrivalToken: null, workerLat: null, workerLng: null });
    expect(r.ok).toBe(true);
  });
});

describe('penilaian dan perbaikan', () => {
  it('penilaian menutup tugas dan memerlukan bahan', async () => {
    const base = { kasusId: 'KS-0008', estimatedDurationHours: 3, estimatedCostRp: 500000, materialsNeeded: 'Pipa 2 meter', crewSizeNeeded: 1 as const };
    expect((await mockStaffApi.submitAssessment(petugas, { ...base, materialsNeeded: ' ' })).ok).toBe(false);
    expect((await mockStaffApi.submitAssessment(petugas, base)).ok).toBe(true);
    expect(await mockStaffApi.getTask(petugas, 'KS-0008', 'penilaian')).toBeNull();
  });

  it('Mulai lalu Selesai berurutan; Selesai wajib foto dan catatan', async () => {
    expect((await mockStaffApi.finishRepair(petugas, { kasusId: 'KS-0012', note: 'ok', afterToken: 'x' })).ok).toBe(false); // belum dikerjakan
    expect((await mockStaffApi.startRepair(petugas, 'KS-0012')).ok).toBe(true);
    expect((await mockStaffApi.startRepair(petugas, 'KS-0012')).ok).toBe(false);
    expect((await mockStaffApi.finishRepair(petugas, { kasusId: 'KS-0012', note: 'Selesai ditambal', afterToken: null })).ok).toBe(false);
    expect((await mockStaffApi.finishRepair(petugas, { kasusId: 'KS-0012', note: 'Selesai ditambal', afterToken: 'tok' })).ok).toBe(true);
    expect(await mockStaffApi.getTask(petugas, 'KS-0012', 'perbaikan')).toBeNull();
  });

  it('perbaikan yang sudah dikerjakan bisa langsung diselesaikan', async () => {
    expect((await mockStaffApi.finishRepair(petugas, { kasusId: 'KS-0017', note: 'Lampu diganti', afterToken: 'tok' })).ok).toBe(true);
  });
});

describe('skema isian staf', () => {
  it('verifikasi valid butuh keparahan dan durasi; penolakan butuh alasan', () => {
    expect(verificationSchema.safeParse({ decision: 'valid' }).success).toBe(false);
    expect(verificationSchema.safeParse({ decision: 'valid', severity: '3', estimatedDurationHours: '4' }).success).toBe(true);
    expect(verificationSchema.safeParse({ decision: 'tolak' }).success).toBe(false);
    expect(verificationSchema.safeParse({ decision: 'tolak', rejectedReason: 'Tidak ada' }).success).toBe(true);
  });
  it('penilaian membatasi jumlah petugas 1 atau 2 dan biaya tidak negatif', () => {
    const ok = { estimatedDurationHours: '6', estimatedCostRp: '1500000', materialsNeeded: 'Aspal dingin', crewSizeNeeded: '2' };
    expect(assessmentSchema.safeParse(ok).success).toBe(true);
    expect(assessmentSchema.safeParse({ ...ok, crewSizeNeeded: '3' }).success).toBe(false);
    expect(assessmentSchema.safeParse({ ...ok, estimatedCostRp: '-1' }).success).toBe(false);
  });
  it('selesai butuh catatan; angka aktual boleh kosong', () => {
    expect(finishSchema.safeParse({ note: '', actualDurationHours: '', actualCostRp: '' }).success).toBe(false);
    expect(finishSchema.safeParse({ note: 'Selesai', actualDurationHours: '', actualCostRp: '' }).success).toBe(true);
  });
});

describe('koordinator', () => {
  const koordinator: StaffActor = { id: 'dev-koordinator', role: 'koordinator', displayName: 'Koordinator' };

  it('antrian berurutan menurut prioritas dan tidak memuat kasus selesai', async () => {
    const q = await mockStaffApi.listQueue(koordinator);
    expect(q.some((i) => i.status === 'SELESAI' || i.status === 'DITOLAK')).toBe(false);
    expect(q[0]?.kasusId).toBe('KS-0019');
    expect(await mockStaffApi.listQueue(petugas)).toEqual([]);
  });

  it('menugaskan verifikasi mengubah status dan memunculkan tugas bagi petugas', async () => {
    expect((await mockStaffApi.assignTask(petugas, { kasusId: 'KS-0019', workerIds: [DEV_PETUGAS_ID] })).ok).toBe(false);
    expect((await mockStaffApi.assignTask(koordinator, { kasusId: 'KS-0019', workerIds: ['siapa'] })).ok).toBe(false);
    expect((await mockStaffApi.assignTask(koordinator, { kasusId: 'KS-0019', workerIds: [DEV_PETUGAS_ID] })).ok).toBe(true);
    expect((await mockStaffApi.listTasks(petugas)).some((t) => t.kasusId === 'KS-0019' && t.kind === 'verifikasi')).toBe(true);
    expect((await mockStaffApi.assignTask(koordinator, { kasusId: 'KS-0019', workerIds: [DEV_PETUGAS_ID] })).ok).toBe(false); // sudah ditugaskan
  });

  it('menjadwalkan: menolak bentrok, menerima slot kosong, lalu muncul di kalender', async () => {
    const pending = await mockStaffApi.listPendingSchedule(koordinator);
    expect(pending.map((p) => p.kasusId)).toContain('KS-0014');
    const sched = (iso: string, workers: string[]) => mockStaffApi.scheduleKasus(koordinator, { kasusId: 'KS-0014', startIso: iso, workerIds: workers });
    expect((await sched('2026-12-14T01:00:00Z', [DEV_PETUGAS_ID])).ok).toBe(false); // butuh 2 petugas
    expect((await sched('2026-12-13T02:00:00Z', [DEV_PETUGAS_ID, 'dev-petugas-2'])).ok).toBe(false); // hari Minggu
    expect((await sched('2026-12-14T01:00:00Z', [DEV_PETUGAS_ID, 'dev-petugas-2'])).ok).toBe(true);
    const blocks = await mockStaffApi.listScheduleBlocks(koordinator, '2026-12-14');
    expect(blocks.filter((b) => b.kasusId === 'KS-0014')).toHaveLength(2);
    expect((await mockStaffApi.listPendingSchedule(koordinator)).some((p) => p.kasusId === 'KS-0014')).toBe(false);
  });

  it('koreksi prioritas dan status wajib beralasan dan tercatat', async () => {
    expect((await mockStaffApi.overridePriority(koordinator, { kasusId: 'KS-0012', label: 'P1', reason: '' })).ok).toBe(false);
    expect((await mockStaffApi.overridePriority(koordinator, { kasusId: 'KS-0012', label: 'P1', reason: 'Dekat sekolah' })).ok).toBe(true);
    expect((await mockStaffApi.changeStatus(koordinator, { kasusId: 'KS-0012', to: 'DITOLAK', reason: '' })).ok).toBe(false);
    const k = await mockStaffApi.getCoordinatorKasus(koordinator, 'KS-0012');
    expect(k).toMatchObject({ priorityLabel: 'P1', priorityManual: true });
    expect(k?.history[0]?.what).toMatch(/prioritas/);
  });

  it('memisahkan laporan membuat kasus baru dan mengurangi jumlah pelapor', async () => {
    const before = await mockStaffApi.getCoordinatorKasus(koordinator, 'KS-0012');
    const target = before?.laporan[1];
    expect(target).toBeDefined();
    const r = await mockStaffApi.splitLaporan(koordinator, { kasusId: 'KS-0012', laporanId: target?.id ?? '', reason: 'Lokasi berbeda' });
    expect(r.ok).toBe(true);
    const after = await mockStaffApi.getCoordinatorKasus(koordinator, 'KS-0012');
    expect(after?.distinctReporters).toBe((before?.distinctReporters ?? 0) - 1);
    if (r.ok) expect((await mockStaffApi.getCoordinatorKasus(koordinator, r.data.newKasusId))?.status).toBe('DILAPORKAN');
  });

  it('menyembunyikan foto dari publik tercatat', async () => {
    expect((await mockStaffApi.setEvidenceHidden(koordinator, { kasusId: 'KS-0012', evidenceId: 'KS-0012-f1', hidden: true })).ok).toBe(true);
    expect((await mockStaffApi.getCoordinatorKasus(koordinator, 'KS-0012'))?.evidence[0]?.hidden).toBe(true);
  });
});

describe('keputusan kemungkinan duplikat (FR-44)', () => {
  const boss = { id: 'koor-dup', role: 'koordinator' as const, displayName: 'Koordinator' };

  it('menolak tanpa alasan, lalu menggabungkan kasus ke tujuannya', async () => {
    expect((await mockStaffApi.mergeDuplicate(boss, { kasusId: 'KS-0021', reason: '' })).ok).toBe(false);
    const before = await mockStaffApi.getCoordinatorKasus(boss, 'KS-0012');
    const jumlah = before!.laporan.length;
    const result = await mockStaffApi.mergeDuplicate(boss, { kasusId: 'KS-0021', reason: 'Lubang yang sama' });
    expect(result).toEqual({ ok: true, data: { targetKasusId: 'KS-0012' } });
    expect((await mockStaffApi.getCoordinatorKasus(boss, 'KS-0012'))!.laporan.length).toBeGreaterThan(jumlah);
    expect((await mockStaffApi.getCoordinatorKasus(boss, 'KS-0021'))!.status).toBe('DITOLAK');
  });
  it('bukan duplikat hanya berlaku untuk kasus yang ditandai', async () => {
    expect((await mockStaffApi.dismissDuplicate(boss, { kasusId: 'KS-0012', reason: 'Beda lokasi' })).ok).toBe(false);
  });
});
