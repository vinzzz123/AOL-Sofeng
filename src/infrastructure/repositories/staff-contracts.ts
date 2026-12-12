import type { Kasus, KasusStatus, StaffRole, SupportedMediaMime } from '@/domain/types';

/** Satu kasus beserta data kerja staf yang dibutuhkan layar petugas dan koordinator. */
export interface StaffKasusRecord {
  kasus: Kasus;
  gpsFlagged: boolean;
  assessment: { durationHours: number; crewSize: 1 | 2; costRp: number; materials: string } | null;
  schedule: { start: string; end: string; workerIds: string[] } | null;
}

export interface StaffMember {
  id: string;
  displayName: string;
  role: StaffRole;
}

export interface ScheduledSlot {
  kasusId: string;
  workerId: string;
  start: string;
  end: string;
}

export interface StaffLaporanRow {
  id: string;
  reporterName: string;
  reporterPhone: string | null;
  description: string;
  createdAt: string;
}

export interface StaffHistoryRow {
  /** Kasus tempat peristiwa terjadi; beda dari kasus yang dibuka bila itu penutupan kasus yang digabung AI ke sini. */
  kasusId: string;
  actorRole: string;
  at: string;
  actorName: string;
  fromStatus: KasusStatus | null;
  toStatus: KasusStatus;
  note: string | null;
}

/** Foto yang sudah lolos /api/uploads/verify dan siap dicatat sebagai bukti. */
export interface StaffPhoto {
  storagePath: string;
  mimeType: SupportedMediaMime;
  sizeBytes: number;
  exifStripped: boolean;
}

/**
 * Port data alur kerja staf. Setiap operasi tulis atomik di database (satu transaksi) dan melempar
 * StaffWriteError dengan kode stabil bila status sudah berubah, petugas tidak ditugaskan, atau jadwal bentrok.
 */
export interface StaffWorkflowRepository {
  getRecord(kasusId: string): Promise<StaffKasusRecord | null>;
  /** Kasus yang belum SELESAI atau DITOLAK (antrean, daftar tugas), paling banyak `limit`. */
  listOpenRecords(limit: number): Promise<StaffKasusRecord[]>;
  listActiveStaff(): Promise<StaffMember[]>;
  listScheduledSlots(fromIso: string, toIso: string): Promise<ScheduledSlot[]>;
  listLaporan(kasusId: string): Promise<StaffLaporanRow[]>;
  listHistory(kasusId: string): Promise<StaffHistoryRow[]>;

  assign(input: { kasusId: string; expectedStatus: KasusStatus; kind: 'verifikasi' | 'penilaian'; petugasId: string; actorId: string; note: string | null }): Promise<void>;
  submitVerification(input: {
    kasusId: string;
    petugasId: string;
    isValid: boolean;
    severity: number | null;
    durationHours: number | null;
    notes: string | null;
    rejectedReason: string | null;
    lat: number;
    lng: number;
    distanceMeters: number;
    gpsFlagged: boolean;
    photo: StaffPhoto | null;
  }): Promise<void>;
  submitAssessment(input: { kasusId: string; petugasId: string; durationHours: number; costRp: number; materials: string; crewSize: 1 | 2; notes: string | null }): Promise<void>;
  schedule(input: { kasusId: string; startIso: string; endIso: string; actorId: string; workerIds: string[] }): Promise<void>;
  startRepair(kasusId: string, petugasId: string): Promise<void>;
  finishRepair(input: { kasusId: string; petugasId: string; note: string; actualHours: number | null; actualCostRp: number | null; photo: StaffPhoto }): Promise<void>;
  changeStatus(input: { kasusId: string; expectedStatus: KasusStatus; to: KasusStatus; actorId: string; reason: string }): Promise<void>;
  setEvidenceHidden(input: { kasusId: string; buktiId: string; hidden: boolean; reason: string | null }): Promise<boolean>;
}

export type StaffWriteErrorCode =
  | 'FORBIDDEN'
  | 'KASUS_NOT_FOUND'
  | 'STATUS_CHANGED'
  | 'NOT_ASSIGNED'
  | 'INVALID_WORKER'
  | 'NOT_AWAITING_ASSIGNMENT'
  | 'ALREADY_ASSESSED'
  | 'NOT_ASSESSED'
  | 'INVALID_SCHEDULE'
  | 'SCHEDULE_CONFLICT'
  | 'FINISH_EVIDENCE_REQUIRED'
  | 'REASON_REQUIRED'
  | 'INVALID_EVIDENCE'
  | 'PREREQUISITE_MISSING';

export class StaffWriteError extends Error {
  constructor(public readonly code: StaffWriteErrorCode) {
    super(code);
    this.name = 'StaffWriteError';
  }
}
