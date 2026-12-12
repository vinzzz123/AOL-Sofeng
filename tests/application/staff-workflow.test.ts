import { describe, expect, it } from 'vitest';
import { isAppError } from '@/application/errors';
import {
  assignTaskUseCase,
  changeStatusUseCase,
  finishRepairUseCase,
  scheduleKasusUseCase,
  setEvidenceHiddenUseCase,
  startRepairUseCase,
  submitAssessmentUseCase,
  submitVerificationUseCase,
  type StaffActorRef,
  type StaffWorkflowDeps,
} from '@/application/staff-workflow';
import { signUploadToken } from '@/application/verify-upload';
import { jakartaDate } from '@/domain/schedule';
import type { Kasus, KasusStatus, MediaStage } from '@/domain/types';
import { InMemoryKasusRepository } from '@/infrastructure/repositories/in-memory-kasus-repository';
import {
  StaffWriteError,
  type ScheduledSlot,
  type StaffKasusRecord,
  type StaffMember,
  type StaffWorkflowRepository,
  type StaffWriteErrorCode,
} from '@/infrastructure/repositories/staff-contracts';

const SECRET = 'uji-rahasia-token-unggahan-32-karakter!!';
const KOOR: StaffActorRef = { id: 'koor-1', role: 'koordinator', displayName: 'Koordinator Uji' };
const P1: StaffActorRef = { id: 'pet-1', role: 'petugas', displayName: 'Petugas Satu' };
const P2: StaffActorRef = { id: 'pet-2', role: 'petugas', displayName: 'Petugas Dua' };
// Senin 14 Des 2026, jam kerja; "sekarang" dibuat sebelum itu supaya jadwal tidak dianggap lewat.
const NOW = new Date('2026-12-13T00:00:00Z');

function kasus(id: string, status: KasusStatus, extra: Partial<Kasus> = {}): Kasus {
  return {
    id,
    damageType: 'jalan_rusak',
    lat: -6.2036,
    lng: 106.7805,
    addressHint: null,
    status,
    priorityScore: 40,
    priorityLabel: 'P3',
    priorityReason: 'uji',
    prioritySource: 'baseline',
    priorityLockedManual: false,
    severity: null,
    distinctReporters: 1,
    possibleDuplicateOf: null,
    duplicateFlag: 'none',
    assignedVerifierId: null,
    assignedEstimatorId: null,
    rejectedReason: null,
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...extra,
  };
}

/** Repository palsu: menyimpan panggilan tulis dan bisa dipaksa melempar galat database. */
class FakeStaffRepo implements StaffWorkflowRepository {
  records = new Map<string, StaffKasusRecord>();
  slots: ScheduledSlot[] = [];
  staff: StaffMember[] = [
    { id: KOOR.id, displayName: KOOR.displayName, role: 'koordinator' },
    { id: P1.id, displayName: P1.displayName, role: 'petugas' },
    { id: P2.id, displayName: P2.displayName, role: 'petugas' },
  ];
  calls: Array<{ op: string; input: unknown }> = [];
  failWith: StaffWriteErrorCode | null = null;
  hiddenOk = true;

  add(record: Partial<StaffKasusRecord> & { kasus: Kasus }) {
    this.records.set(record.kasus.id, { gpsFlagged: false, assessment: null, schedule: null, ...record });
  }
  private write(op: string, input: unknown) {
    if (this.failWith) throw new StaffWriteError(this.failWith);
    this.calls.push({ op, input });
  }
  async getRecord(id: string) {
    return this.records.get(id) ?? null;
  }
  async listOpenRecords() {
    return [...this.records.values()];
  }
  async listActiveStaff() {
    return this.staff;
  }
  async listScheduledSlots() {
    return this.slots;
  }
  async listLaporan() {
    return [];
  }
  async listHistory() {
    return [];
  }
  async assign(input: unknown) {
    this.write('assign', input);
  }
  async submitVerification(input: unknown) {
    this.write('verify', input);
  }
  async submitAssessment(input: unknown) {
    this.write('assess', input);
  }
  async schedule(input: unknown) {
    this.write('schedule', input);
  }
  async startRepair(kasusId: string, petugasId: string) {
    this.write('start', { kasusId, petugasId });
  }
  async finishRepair(input: unknown) {
    this.write('finish', input);
  }
  async changeStatus(input: unknown) {
    this.write('status', input);
  }
  async setEvidenceHidden(input: unknown) {
    this.write('hide', input);
    return this.hiddenOk;
  }
}

function setup() {
  const staff = new FakeStaffRepo();
  const repo = new InMemoryKasusRepository();
  const background: Array<() => Promise<void>> = [];
  const deps: StaffWorkflowDeps = { staff, repo, aiRuns: repo, signingSecret: SECRET, scheduleBackground: (t) => background.push(t), now: () => NOW };
  return { staff, deps, background };
}

function photoToken(uploadedBy: string, stage: MediaStage, overrides: Partial<{ mediaKind: 'photo' | 'video'; exifStripped: boolean }> = {}): string {
  return signUploadToken(
    {
      storagePath: `${stage}/${uploadedBy}/foto.jpg`,
      stage,
      mediaKind: overrides.mediaKind ?? 'photo',
      mimeType: 'image/jpeg',
      sizeBytes: 1000,
      durationSeconds: null,
      exifStripped: overrides.exifStripped ?? true,
      uploadedBy,
      exp: Date.now() + 10 * 60 * 1000,
    },
    SECRET,
  );
}

async function expectAppError(promise: Promise<unknown>, code: string): Promise<string> {
  try {
    await promise;
  } catch (err) {
    expect(isAppError(err)).toBe(true);
    if (isAppError(err)) {
      expect(err.code).toBe(code);
      return err.message;
    }
  }
  throw new Error(`Diharapkan AppError ${code}, tetapi tidak ada galat`);
}

describe('Penugasan oleh koordinator', () => {
  it('menugaskan satu petugas untuk verifikasi dari status DILAPORKAN', async () => {
    const { staff, deps } = setup();
    staff.add({ kasus: kasus('KS-0001', 'DILAPORKAN') });
    await assignTaskUseCase({ actor: KOOR, kasusId: 'KS-0001', workerIds: [P1.id], note: ' cek lokasi ' }, deps);
    expect(staff.calls).toEqual([{ op: 'assign', input: { kasusId: 'KS-0001', expectedStatus: 'DILAPORKAN', kind: 'verifikasi', petugasId: P1.id, actorId: KOOR.id, note: 'cek lokasi' } }]);
  });

  it('menugaskan penilaian dari TERVERIFIKASI', async () => {
    const { staff, deps } = setup();
    staff.add({ kasus: kasus('KS-0002', 'TERVERIFIKASI') });
    await assignTaskUseCase({ actor: KOOR, kasusId: 'KS-0002', workerIds: [P2.id] }, deps);
    expect(staff.calls[0]?.input).toMatchObject({ kind: 'penilaian', expectedStatus: 'TERVERIFIKASI', note: null });
  });

  it('menolak dua petugas, petugas sebagai pemberi tugas, dan kasus yang tidak menunggu penugasan', async () => {
    const { staff, deps } = setup();
    staff.add({ kasus: kasus('KS-0001', 'DILAPORKAN') });
    staff.add({ kasus: kasus('KS-0003', 'DIJADWALKAN') });
    await expectAppError(assignTaskUseCase({ actor: KOOR, kasusId: 'KS-0001', workerIds: [P1.id, P2.id] }, deps), 'ONE_WORKER_REQUIRED');
    await expectAppError(assignTaskUseCase({ actor: P1, kasusId: 'KS-0001', workerIds: [P1.id] }, deps), 'FORBIDDEN');
    await expectAppError(assignTaskUseCase({ actor: KOOR, kasusId: 'KS-0003', workerIds: [P1.id] }, deps), 'NOT_AWAITING_ASSIGNMENT');
    await expectAppError(assignTaskUseCase({ actor: KOOR, kasusId: 'KS-9999', workerIds: [P1.id] }, deps), 'KASUS_NOT_FOUND');
    expect(staff.calls).toHaveLength(0);
  });

  it('menerjemahkan galat database ke pesan Indonesia', async () => {
    const { staff, deps } = setup();
    staff.add({ kasus: kasus('KS-0001', 'DILAPORKAN') });
    staff.failWith = 'STATUS_CHANGED';
    const message = await expectAppError(assignTaskUseCase({ actor: KOOR, kasusId: 'KS-0001', workerIds: [P1.id] }, deps), 'STATUS_CHANGED');
    expect(message).toMatch(/Status kasus sudah berubah/);
  });
});

describe('Verifikasi lapangan oleh petugas (FR-30)', () => {
  const assigned = () => kasus('KS-0010', 'MENUNGGU_VERIFIKASI', { assignedVerifierId: P1.id });
  const valid = { isValid: true, severity: 4, estimatedDurationHours: 3, workerLat: -6.2036, workerLng: 106.7806 };

  it('menyimpan verifikasi dengan foto, jarak GPS, lalu menjadwalkan hitung ulang prioritas', async () => {
    const { staff, deps, background } = setup();
    staff.add({ kasus: assigned() });
    const result = await submitVerificationUseCase({ actor: P1, kasusId: 'KS-0010', ...valid, arrivalToken: photoToken(P1.id, 'verifikasi') }, deps);
    expect(result.flagged).toBe(false);
    expect(staff.calls[0]).toMatchObject({ op: 'verify', input: { isValid: true, severity: 4, durationHours: 3, photo: { storagePath: `verifikasi/${P1.id}/foto.jpg` } } });
    expect(background).toHaveLength(1);
  });

  it('menandai kedatangan yang jauh dari titik laporan', async () => {
    const { staff, deps } = setup();
    staff.add({ kasus: assigned() });
    const result = await submitVerificationUseCase({ actor: P1, kasusId: 'KS-0010', ...valid, workerLat: -6.21, workerLng: 106.79, arrivalToken: photoToken(P1.id, 'verifikasi') }, deps);
    expect(result.flagged).toBe(true);
    expect(result.distanceMeters).toBeGreaterThan(500);
  });

  it('penolakan tidak butuh foto tetapi wajib beralasan, dan tidak memicu AI', async () => {
    const { staff, deps, background } = setup();
    staff.add({ kasus: assigned() });
    await expectAppError(submitVerificationUseCase({ actor: P1, kasusId: 'KS-0010', isValid: false, rejectedReason: '  ', arrivalToken: null, workerLat: -6.2, workerLng: 106.78 }, deps), 'INVALID_TRANSITION');
    await submitVerificationUseCase({ actor: P1, kasusId: 'KS-0010', isValid: false, rejectedReason: 'Sudah diperbaiki warga', arrivalToken: null, workerLat: -6.2, workerLng: 106.78 }, deps);
    expect(staff.calls[0]?.input).toMatchObject({ isValid: false, rejectedReason: 'Sudah diperbaiki warga', severity: null, photo: null });
    expect(background).toHaveLength(0);
  });

  it('menolak petugas lain, tanpa lokasi, tanpa foto, dan foto milik orang lain atau tahap lain', async () => {
    const { staff, deps } = setup();
    staff.add({ kasus: assigned() });
    await expectAppError(submitVerificationUseCase({ actor: P2, kasusId: 'KS-0010', ...valid, arrivalToken: photoToken(P2.id, 'verifikasi') }, deps), 'NOT_ASSIGNED');
    await expectAppError(submitVerificationUseCase({ actor: P1, kasusId: 'KS-0010', ...valid, workerLat: null, arrivalToken: photoToken(P1.id, 'verifikasi') }, deps), 'ARRIVAL_LOCATION_REQUIRED');
    await expectAppError(submitVerificationUseCase({ actor: P1, kasusId: 'KS-0010', ...valid, workerLat: 0, workerLng: 0, arrivalToken: photoToken(P1.id, 'verifikasi') }, deps), 'INVALID_COORDINATES');
    await expectAppError(submitVerificationUseCase({ actor: P1, kasusId: 'KS-0010', ...valid, workerLat: 95, workerLng: 106.78, arrivalToken: photoToken(P1.id, 'verifikasi') }, deps), 'INVALID_COORDINATES');
    await expectAppError(submitVerificationUseCase({ actor: P1, kasusId: 'KS-0010', ...valid, arrivalToken: null }, deps), 'ARRIVAL_PHOTO_REQUIRED');
    await expectAppError(submitVerificationUseCase({ actor: P1, kasusId: 'KS-0010', ...valid, arrivalToken: photoToken(P2.id, 'verifikasi') }, deps), 'FORBIDDEN_ATTACHMENT');
    await expectAppError(submitVerificationUseCase({ actor: P1, kasusId: 'KS-0010', ...valid, arrivalToken: photoToken(P1.id, 'selesai') }, deps), 'INVALID_ATTACHMENT_STAGE');
    await expectAppError(submitVerificationUseCase({ actor: P1, kasusId: 'KS-0010', ...valid, arrivalToken: photoToken(P1.id, 'verifikasi', { mediaKind: 'video' }) }, deps), 'INVALID_ATTACHMENT_KIND');
    await expectAppError(submitVerificationUseCase({ actor: P1, kasusId: 'KS-0010', ...valid, arrivalToken: 'token-palsu.abc' }, deps), 'INVALID_UPLOAD_TOKEN');
    expect(staff.calls).toHaveLength(0);
  });
});

describe('Penilaian, mulai, dan selesai', () => {
  it('penilaian wajib menyebut bahan dan hanya oleh petugas', async () => {
    const { staff, deps } = setup();
    const input = { kasusId: 'KS-0020', estimatedDurationHours: 3, estimatedCostRp: 500_000, materialsNeeded: ' aspal dingin ', crewSizeNeeded: 2 as const };
    await submitAssessmentUseCase({ actor: P1, ...input }, deps);
    expect(staff.calls[0]?.input).toMatchObject({ petugasId: P1.id, materials: 'aspal dingin', crewSize: 2, notes: null });
    await expectAppError(submitAssessmentUseCase({ actor: P1, ...input, materialsNeeded: '  ' }, deps), 'MATERIALS_REQUIRED');
    await expectAppError(submitAssessmentUseCase({ actor: KOOR, ...input }, deps), 'FORBIDDEN');
  });

  it('mulai oleh petugas; tim lain ditolak oleh database', async () => {
    const { staff, deps } = setup();
    await startRepairUseCase({ actor: P1, kasusId: 'KS-0030' }, deps);
    expect(staff.calls[0]).toEqual({ op: 'start', input: { kasusId: 'KS-0030', petugasId: P1.id } });
    staff.failWith = 'NOT_ASSIGNED';
    await expectAppError(startRepairUseCase({ actor: P2, kasusId: 'KS-0030' }, deps), 'NOT_ASSIGNED');
  });

  it('selesai wajib foto sesudah tahap selesai dan catatan', async () => {
    const { staff, deps } = setup();
    await expectAppError(finishRepairUseCase({ actor: P1, kasusId: 'KS-0030', note: 'beres', afterToken: null }, deps), 'AFTER_PHOTO_REQUIRED');
    await expectAppError(finishRepairUseCase({ actor: P1, kasusId: 'KS-0030', note: ' ', afterToken: photoToken(P1.id, 'selesai') }, deps), 'NOTE_REQUIRED');
    await expectAppError(finishRepairUseCase({ actor: P1, kasusId: 'KS-0030', note: 'beres', afterToken: photoToken(P1.id, 'verifikasi') }, deps), 'INVALID_ATTACHMENT_STAGE');
    await expectAppError(finishRepairUseCase({ actor: P1, kasusId: 'KS-0030', note: 'beres', afterToken: photoToken(P1.id, 'selesai', { exifStripped: false }) }, deps), 'EXIF_NOT_STRIPPED');
    await finishRepairUseCase({ actor: P1, kasusId: 'KS-0030', note: ' lubang ditambal ', afterToken: photoToken(P1.id, 'selesai'), actualDurationHours: 2 }, deps);
    expect(staff.calls[0]?.input).toMatchObject({ note: 'lubang ditambal', actualHours: 2, actualCostRp: null, photo: { storagePath: `selesai/${P1.id}/foto.jpg` } });
  });
});

describe('Penjadwalan perbaikan (FR-43)', () => {
  const assessedCase = (crewSize: 1 | 2 = 2) => ({ kasus: kasus('KS-0040', 'DALAM_PENILAIAN'), assessment: { durationHours: 3, crewSize, costRp: 1, materials: 'x' } });
  const at = (hour: number) => jakartaDate('2026-12-14', hour).toISOString();

  it('menjadwalkan pekerjaan 2 petugas saat keduanya bebas', async () => {
    const { staff, deps } = setup();
    staff.add(assessedCase());
    await scheduleKasusUseCase({ actor: KOOR, kasusId: 'KS-0040', startIso: at(9), workerIds: [P1.id, P2.id] }, deps);
    expect(staff.calls[0]?.input).toMatchObject({ startIso: at(9), endIso: at(12), workerIds: [P1.id, P2.id] });
  });

  it('menolak bentrok dengan nama petugas asli, di luar jam kerja, waktu lewat, dan bukan petugas', async () => {
    const { staff, deps } = setup();
    staff.add(assessedCase());
    staff.slots = [{ kasusId: 'KS-0050', workerId: P1.id, start: at(8), end: at(11) }];
    const clash = await expectAppError(scheduleKasusUseCase({ actor: KOOR, kasusId: 'KS-0040', startIso: at(9), workerIds: [P1.id, P2.id] }, deps), 'INVALID_SLOT');
    expect(clash).toContain('Petugas Satu');
    await expectAppError(scheduleKasusUseCase({ actor: KOOR, kasusId: 'KS-0040', startIso: at(15), workerIds: [P1.id, P2.id] }, deps), 'INVALID_SLOT');
    await expectAppError(scheduleKasusUseCase({ actor: KOOR, kasusId: 'KS-0040', startIso: '2026-12-12T02:00:00Z', workerIds: [P1.id, P2.id] }, deps), 'START_IN_PAST');
    await expectAppError(scheduleKasusUseCase({ actor: KOOR, kasusId: 'KS-0040', startIso: at(12), workerIds: [P1.id, KOOR.id] }, deps), 'INVALID_WORKER');
    await expectAppError(scheduleKasusUseCase({ actor: KOOR, kasusId: 'KS-0040', startIso: at(12), workerIds: [P1.id] }, deps), 'INVALID_SLOT');
    expect(staff.calls).toHaveLength(0);
  });

  it('kasus tanpa penilaian tidak bisa dijadwalkan', async () => {
    const { staff, deps } = setup();
    staff.add({ kasus: kasus('KS-0041', 'DALAM_PENILAIAN') });
    await expectAppError(scheduleKasusUseCase({ actor: KOOR, kasusId: 'KS-0041', startIso: at(9), workerIds: [P1.id] }, deps), 'NOT_ASSESSED');
  });
});

describe('Ubah status manual dan sembunyikan foto', () => {
  it('ubah status butuh alasan dan status yang berbeda', async () => {
    const { staff, deps } = setup();
    staff.add({ kasus: kasus('KS-0060', 'DIJADWALKAN') });
    await expectAppError(changeStatusUseCase({ actor: KOOR, kasusId: 'KS-0060', to: 'DITOLAK', reason: '' }, deps), 'INVALID_TRANSITION');
    await expectAppError(changeStatusUseCase({ actor: KOOR, kasusId: 'KS-0060', to: 'DIJADWALKAN', reason: 'sama' }, deps), 'INVALID_TRANSITION');
    await changeStatusUseCase({ actor: KOOR, kasusId: 'KS-0060', to: 'DITOLAK', reason: ' anggaran habis ' }, deps);
    expect(staff.calls[0]?.input).toEqual({ kasusId: 'KS-0060', expectedStatus: 'DIJADWALKAN', to: 'DITOLAK', actorId: KOOR.id, reason: 'anggaran habis' });
  });

  it('ubah status manual menolak pindah ke tahap butuh petugas atau jadwal bila prasyarat belum ada', async () => {
    const { staff, deps } = setup();
    staff.add({ kasus: kasus('KS-0061', 'DILAPORKAN') });
    await expectAppError(changeStatusUseCase({ actor: KOOR, kasusId: 'KS-0061', to: 'MENUNGGU_VERIFIKASI', reason: 'Cek cepat' }, deps), 'PREREQUISITE_MISSING');
    await expectAppError(changeStatusUseCase({ actor: KOOR, kasusId: 'KS-0061', to: 'DALAM_PENILAIAN', reason: 'Nilai cepat' }, deps), 'PREREQUISITE_MISSING');
    await expectAppError(changeStatusUseCase({ actor: KOOR, kasusId: 'KS-0061', to: 'DIJADWALKAN', reason: 'Jadwal cepat' }, deps), 'PREREQUISITE_MISSING');
    await expectAppError(changeStatusUseCase({ actor: KOOR, kasusId: 'KS-0061', to: 'DIKERJAKAN', reason: 'Kerjakan cepat' }, deps), 'PREREQUISITE_MISSING');
    expect(staff.calls).toHaveLength(0);

    staff.add({
      kasus: kasus('KS-0062', 'DIJADWALKAN'),
      schedule: { start: '2026-12-14T01:00:00Z', end: '2026-12-14T03:00:00Z', workerIds: [P1.id] },
    });
    await changeStatusUseCase({ actor: KOOR, kasusId: 'KS-0062', to: 'DIKERJAKAN', reason: 'Petugas sudah mulai di lapangan' }, deps);
    expect(staff.calls).toHaveLength(1);
  });

  it('foto yang tidak ada di kasus menghasilkan 404', async () => {
    const { staff, deps } = setup();
    await setEvidenceHiddenUseCase({ actor: KOOR, kasusId: 'KS-0060', evidenceId: 'b-1', hidden: true }, deps);
    expect(staff.calls[0]?.input).toMatchObject({ hidden: true, reason: 'Disembunyikan oleh Koordinator Uji' });
    staff.hiddenOk = false;
    await expectAppError(setEvidenceHiddenUseCase({ actor: KOOR, kasusId: 'KS-0060', evidenceId: 'b-x', hidden: false }, deps), 'EVIDENCE_NOT_FOUND');
  });
});
