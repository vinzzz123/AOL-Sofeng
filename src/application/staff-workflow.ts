import { evaluateWorkerArrivalDistance } from '@/domain/geo';
import { validateSlot, type Slot } from '@/domain/schedule';
import { canOverrideStatus, canTransition } from '@/domain/status';
import type { KasusStatus, MediaStage, StaffRole } from '@/domain/types';
import type { AiService } from '@/infrastructure/ai/contracts';
import { triggerAiAfterVerified } from '@/infrastructure/ai/hooks';
import type { AiRunRepository, KasusRepository } from '@/infrastructure/repositories/contracts';
import {
  StaffWriteError,
  type StaffKasusRecord,
  type StaffPhoto,
  type StaffWorkflowRepository,
  type StaffWriteErrorCode,
} from '@/infrastructure/repositories/staff-contracts';
import { AppError } from './errors';
import { verifyUploadToken } from './verify-upload';

/**
 * Alur kerja staf di data nyata (FR-30 s.d. FR-45): penugasan, verifikasi, penilaian, penjadwalan, mulai,
 * selesai, ubah status, sembunyikan foto. Aturan status dan jadwal dari domain; penulisan atomik di database.
 */

export interface StaffActorRef {
  id: string;
  role: StaffRole;
  displayName: string;
}

export interface StaffWorkflowDeps {
  staff: StaffWorkflowRepository;
  repo: KasusRepository;
  aiRuns: AiRunRepository;
  aiService?: AiService;
  /** Bawaan: UPLOAD_SIGNING_SECRET dari env (lihat verify-upload). */
  signingSecret?: string;
  /** after() di server action; bawaan: jalan tanpa ditunggu. */
  scheduleBackground?: (task: () => Promise<void>) => void;
  now?: () => Date;
}

const WRITE_MESSAGES: Record<StaffWriteErrorCode, [number, string]> = {
  FORBIDDEN: [403, 'Hanya koordinator yang dapat melakukan tindakan ini'],
  KASUS_NOT_FOUND: [404, 'Kasus tidak ditemukan'],
  STATUS_CHANGED: [409, 'Status kasus sudah berubah. Muat ulang halaman lalu coba lagi.'],
  NOT_ASSIGNED: [403, 'Tugas ini tidak ditemukan atau bukan tugas Anda'],
  INVALID_WORKER: [400, 'Pilih petugas yang valid'],
  NOT_AWAITING_ASSIGNMENT: [409, 'Kasus ini tidak sedang menunggu penugasan'],
  ALREADY_ASSESSED: [409, 'Penilaian kasus ini sudah dikirim'],
  NOT_ASSESSED: [409, 'Kasus belum selesai dinilai'],
  INVALID_SCHEDULE: [400, 'Jumlah petugas tidak sesuai kebutuhan pekerjaan'],
  SCHEDULE_CONFLICT: [409, 'Petugas sudah punya jadwal pada jam itu'],
  FINISH_EVIDENCE_REQUIRED: [400, 'Foto sesudah perbaikan dan catatan singkat wajib diisi'],
  REASON_REQUIRED: [400, 'Alasan wajib diisi (minimal 3 karakter)'],
  INVALID_EVIDENCE: [400, 'ID foto tidak valid'],
  PREREQUISITE_MISSING: [409, 'Tugaskan petugas atau tetapkan jadwal terlebih dahulu sebelum pindah ke status ini'],
};

/** Galat tulis dari database menjadi AppError dengan pesan Indonesia; galat lain diteruskan apa adanya. */
async function write(action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch (err) {
    if (err instanceof StaffWriteError) {
      const [status, message] = WRITE_MESSAGES[err.code];
      throw new AppError(err.code, status, message);
    }
    throw err;
  }
}

function requireRole(actor: StaffActorRef, role: StaffRole): void {
  if (actor.role !== role) {
    throw new AppError('FORBIDDEN', 403, role === 'koordinator' ? 'Hanya koordinator yang dapat melakukan tindakan ini' : 'Hanya petugas yang dapat melakukan tindakan ini');
  }
}

async function requireRecord(deps: StaffWorkflowDeps, kasusId: string): Promise<StaffKasusRecord> {
  const record = await deps.staff.getRecord(kasusId);
  if (!record) throw new AppError('KASUS_NOT_FOUND', 404, 'Kasus tidak ditemukan');
  return record;
}

function requireTransition(from: KasusStatus, to: KasusStatus, role: StaffRole, reason?: string | null): void {
  const check = canTransition(from, to, role, reason);
  if (!check.allowed) throw new AppError('INVALID_TRANSITION', 409, check.error ?? 'Perubahan status tidak diizinkan');
}

/** Token unggahan dari /api/uploads/verify milik petugas ini, tahap yang benar, berupa foto tanpa EXIF. */
function photoFromToken(token: string, actor: StaffActorRef, stage: MediaStage, secret: string | undefined): StaffPhoto {
  const d = verifyUploadToken(token, secret);
  if (d.uploadedBy !== actor.id) throw new AppError('FORBIDDEN_ATTACHMENT', 403, 'Foto bukan unggahan akun ini');
  if (d.stage !== stage) throw new AppError('INVALID_ATTACHMENT_STAGE', 400, 'Tahap foto tidak sesuai');
  if (d.mediaKind !== 'photo') throw new AppError('INVALID_ATTACHMENT_KIND', 400, 'Bukti di tahap ini harus berupa foto');
  if (!d.exifStripped) throw new AppError('EXIF_NOT_STRIPPED', 400, 'Foto belum melalui pembersihan metadata EXIF');
  return { storagePath: d.storagePath, mimeType: d.mimeType, sizeBytes: d.sizeBytes, exifStripped: d.exifStripped };
}

function runInBackground(deps: StaffWorkflowDeps, task: () => Promise<void>): void {
  const safe = async () => {
    try {
      await task();
    } catch {
      // NFR-07: kegagalan AI tidak membatalkan tindakan staf yang sudah tersimpan
    }
  };
  if (deps.scheduleBackground) deps.scheduleBackground(safe);
  else void safe();
}

const cleanText = (value: string | null | undefined) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

export async function assignTaskUseCase(input: { actor: StaffActorRef; kasusId: string; workerIds: string[]; note?: string | null }, deps: StaffWorkflowDeps): Promise<void> {
  requireRole(input.actor, 'koordinator');
  const record = await requireRecord(deps, input.kasusId);
  const from = record.kasus.status;
  const kind = from === 'DILAPORKAN' ? 'verifikasi' : from === 'TERVERIFIKASI' ? 'penilaian' : null;
  if (!kind) throw new AppError('NOT_AWAITING_ASSIGNMENT', 409, 'Kasus ini tidak sedang menunggu penugasan');
  if (input.workerIds.length !== 1 || !input.workerIds[0]) {
    throw new AppError('ONE_WORKER_REQUIRED', 400, 'Verifikasi dan penilaian ditugaskan ke satu petugas');
  }
  requireTransition(from, kind === 'verifikasi' ? 'MENUNGGU_VERIFIKASI' : 'DALAM_PENILAIAN', 'koordinator');
  await write(() => deps.staff.assign({ kasusId: input.kasusId, expectedStatus: from, kind, petugasId: input.workerIds[0]!, actorId: input.actor.id, note: cleanText(input.note) }));
}

export interface SubmitVerificationInput {
  actor: StaffActorRef;
  kasusId: string;
  isValid: boolean;
  severity?: number;
  estimatedDurationHours?: number;
  notes?: string;
  rejectedReason?: string;
  arrivalToken: string | null;
  workerLat: number | null;
  workerLng: number | null;
}

export async function submitVerificationUseCase(input: SubmitVerificationInput, deps: StaffWorkflowDeps): Promise<{ distanceMeters: number; flagged: boolean }> {
  requireRole(input.actor, 'petugas');
  const record = await requireRecord(deps, input.kasusId);
  if (record.kasus.assignedVerifierId !== input.actor.id || record.kasus.status !== 'MENUNGGU_VERIFIKASI') {
    throw new AppError('NOT_ASSIGNED', 403, 'Tugas ini tidak ditemukan atau bukan tugas Anda');
  }
  const to: KasusStatus = input.isValid ? 'TERVERIFIKASI' : 'DITOLAK';
  requireTransition('MENUNGGU_VERIFIKASI', to, 'petugas', input.rejectedReason);
  if (input.workerLat == null || input.workerLng == null) {
    throw new AppError('ARRIVAL_LOCATION_REQUIRED', 400, 'Tekan "Cek lokasi saya" dulu; lokasi kedatangan wajib dicatat');
  }
  if (input.isValid && (!input.severity || !input.estimatedDurationHours)) {
    throw new AppError('VERIFICATION_FIELDS_REQUIRED', 400, 'Tingkat keparahan dan perkiraan durasi wajib diisi');
  }
  if (input.isValid && !input.arrivalToken) throw new AppError('ARRIVAL_PHOTO_REQUIRED', 400, 'Foto kedatangan wajib diambil');
  const photo = input.arrivalToken ? photoFromToken(input.arrivalToken, input.actor, 'verifikasi', deps.signingSecret) : null;

  let gps: ReturnType<typeof evaluateWorkerArrivalDistance>;
  try {
    gps = evaluateWorkerArrivalDistance(record.kasus.lat, record.kasus.lng, input.workerLat, input.workerLng);
  } catch {
    throw new AppError('INVALID_COORDINATES', 400, 'Koordinat lokasi tidak valid');
  }
  await write(() =>
    deps.staff.submitVerification({
      kasusId: input.kasusId,
      petugasId: input.actor.id,
      isValid: input.isValid,
      severity: input.isValid ? (input.severity ?? null) : null,
      durationHours: input.isValid ? (input.estimatedDurationHours ?? null) : null,
      notes: cleanText(input.notes),
      rejectedReason: input.isValid ? null : cleanText(input.rejectedReason),
      lat: input.workerLat!,
      lng: input.workerLng!,
      distanceMeters: gps.distanceMeters,
      gpsFlagged: gps.needsWarningFlag,
      photo,
    }),
  );

  // Keparahan dari petugas berbobot terbesar di rumus urgensi, jadi prioritas dihitung ulang (FR-60).
  if (input.isValid) {
    runInBackground(deps, () => triggerAiAfterVerified({ kasusId: input.kasusId, deps: { repo: deps.repo, aiRuns: deps.aiRuns, aiService: deps.aiService } }));
  }
  return { distanceMeters: gps.distanceMeters, flagged: gps.needsWarningFlag };
}

export async function submitAssessmentUseCase(
  input: { actor: StaffActorRef; kasusId: string; estimatedDurationHours: number; estimatedCostRp: number; materialsNeeded: string; crewSizeNeeded: 1 | 2; notes?: string },
  deps: StaffWorkflowDeps,
): Promise<void> {
  requireRole(input.actor, 'petugas');
  const materials = input.materialsNeeded.trim();
  if (!materials) throw new AppError('MATERIALS_REQUIRED', 400, 'Bahan dan alat wajib diisi');
  await write(() =>
    deps.staff.submitAssessment({
      kasusId: input.kasusId,
      petugasId: input.actor.id,
      durationHours: input.estimatedDurationHours,
      costRp: input.estimatedCostRp,
      materials,
      crewSize: input.crewSizeNeeded,
      notes: cleanText(input.notes),
    }),
  );
}

/** Slot terjadwal di sekitar satu hari kerja, untuk aturan bentrok FR-43. */
async function slotsAround(deps: StaffWorkflowDeps, start: Date): Promise<Slot[]> {
  const day = 24 * 3600 * 1000;
  const rows = await deps.staff.listScheduledSlots(new Date(start.getTime() - day).toISOString(), new Date(start.getTime() + 2 * day).toISOString());
  return rows.map((r) => ({ kasusId: r.kasusId, workerId: r.workerId, start: new Date(r.start), end: new Date(r.end) }));
}

export async function scheduleKasusUseCase(input: { actor: StaffActorRef; kasusId: string; startIso: string; workerIds: string[] }, deps: StaffWorkflowDeps): Promise<void> {
  requireRole(input.actor, 'koordinator');
  const record = await requireRecord(deps, input.kasusId);
  if (record.kasus.status !== 'DALAM_PENILAIAN' || !record.assessment) throw new AppError('NOT_ASSESSED', 409, 'Kasus belum selesai dinilai');
  requireTransition('DALAM_PENILAIAN', 'DIJADWALKAN', 'koordinator');
  const start = new Date(input.startIso);
  if (Number.isNaN(start.getTime())) throw new AppError('INVALID_START', 400, 'Waktu mulai tidak valid');
  if (start.getTime() < (deps.now?.() ?? new Date()).getTime()) throw new AppError('START_IN_PAST', 400, 'Waktu mulai sudah lewat');

  const staff = await deps.staff.listActiveStaff();
  const petugas = new Map(staff.filter((s) => s.role === 'petugas').map((s) => [s.id, s.displayName]));
  if (!input.workerIds.every((id) => petugas.has(id))) throw new AppError('INVALID_WORKER', 400, 'Pilih petugas yang valid');

  const check = validateSlot(
    { start, durationHours: record.assessment.durationHours, crewSize: record.assessment.crewSize, workerIds: input.workerIds, existing: await slotsAround(deps, start), ignoreKasusId: input.kasusId },
    (id) => petugas.get(id) ?? id,
  );
  if (!check.ok) throw new AppError('INVALID_SLOT', 400, check.error);
  await write(() => deps.staff.schedule({ kasusId: input.kasusId, startIso: start.toISOString(), endIso: check.end.toISOString(), actorId: input.actor.id, workerIds: input.workerIds }));
}

export async function startRepairUseCase(input: { actor: StaffActorRef; kasusId: string }, deps: StaffWorkflowDeps): Promise<void> {
  requireRole(input.actor, 'petugas');
  requireTransition('DIJADWALKAN', 'DIKERJAKAN', 'petugas');
  await write(() => deps.staff.startRepair(input.kasusId, input.actor.id));
}

export async function finishRepairUseCase(
  input: { actor: StaffActorRef; kasusId: string; note: string; afterToken: string | null; actualDurationHours?: number; actualCostRp?: number },
  deps: StaffWorkflowDeps,
): Promise<void> {
  requireRole(input.actor, 'petugas');
  requireTransition('DIKERJAKAN', 'SELESAI', 'petugas');
  if (!input.afterToken) throw new AppError('AFTER_PHOTO_REQUIRED', 400, 'Foto sesudah perbaikan wajib diambil');
  const note = input.note.trim();
  if (!note) throw new AppError('NOTE_REQUIRED', 400, 'Catatan singkat wajib diisi');
  const photo = photoFromToken(input.afterToken, input.actor, 'selesai', deps.signingSecret);
  await write(() => deps.staff.finishRepair({ kasusId: input.kasusId, petugasId: input.actor.id, note, actualHours: input.actualDurationHours ?? null, actualCostRp: input.actualCostRp ?? null, photo }));
}

export async function changeStatusUseCase(input: { actor: StaffActorRef; kasusId: string; to: KasusStatus; reason: string }, deps: StaffWorkflowDeps): Promise<void> {
  requireRole(input.actor, 'koordinator');
  const record = await requireRecord(deps, input.kasusId);
  const check = canOverrideStatus(record.kasus.status, input.to, 'koordinator', input.reason);
  if (!check.allowed) throw new AppError('INVALID_TRANSITION', 409, check.error ?? 'Perubahan status tidak diizinkan');
  if (input.to === 'MENUNGGU_VERIFIKASI' && !record.kasus.assignedVerifierId) {
    throw new AppError('PREREQUISITE_MISSING', 409, 'Tugaskan petugas verifikasi terlebih dahulu melalui tombol Tugaskan');
  }
  if (input.to === 'DALAM_PENILAIAN' && !record.kasus.assignedEstimatorId) {
    throw new AppError('PREREQUISITE_MISSING', 409, 'Tugaskan petugas penilaian terlebih dahulu melalui tombol Tugaskan');
  }
  if ((input.to === 'DIJADWALKAN' || input.to === 'DIKERJAKAN') && !record.schedule) {
    throw new AppError('PREREQUISITE_MISSING', 409, 'Tetapkan jadwal perbaikan terlebih dahulu melalui menu Kalender');
  }
  await write(() => deps.staff.changeStatus({ kasusId: input.kasusId, expectedStatus: record.kasus.status, to: input.to, actorId: input.actor.id, reason: input.reason.trim() }));
}

export async function setEvidenceHiddenUseCase(input: { actor: StaffActorRef; kasusId: string; evidenceId: string; hidden: boolean }, deps: StaffWorkflowDeps): Promise<void> {
  requireRole(input.actor, 'koordinator');
  let changed = false;
  await write(async () => {
    changed = await deps.staff.setEvidenceHidden({ kasusId: input.kasusId, buktiId: input.evidenceId, hidden: input.hidden, reason: input.hidden ? `Disembunyikan oleh ${input.actor.displayName}` : null });
  });
  if (!changed) throw new AppError('EVIDENCE_NOT_FOUND', 404, 'Foto tidak ditemukan');
}
