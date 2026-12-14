import type { DamageType } from '@/config/constants';
import type { KasusStatus, MediaKind, PriorityLabel, SeverityLevel, StaffRole } from '@/domain/types';

export type TaskKind = 'verifikasi' | 'penilaian' | 'perbaikan';

export interface StaffActor {
  id: string;
  role: StaffRole;
  displayName: string;
}

export interface StaffTask {
  kasusId: string;
  kind: TaskKind;
  damageType: DamageType;
  addressHint: string | null;
  lat: number;
  lng: number;
  status: KasusStatus;
  priorityLabel: PriorityLabel;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  crewSize: 1 | 2 | null;
  /** Hanya diisi oleh getTask (halaman detail tugas), bukan oleh daftar tugas. */
  evidence?: CaseEvidence[];
}

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export interface VerificationInput {
  kasusId: string;
  isValid: boolean;
  severity?: SeverityLevel;
  estimatedDurationHours?: number;
  notes?: string;
  rejectedReason?: string;
  arrivalToken: string | null;
  workerLat: number | null;
  workerLng: number | null;
}

export interface AssessmentInput {
  kasusId: string;
  estimatedDurationHours: number;
  estimatedCostRp: number;
  materialsNeeded: string;
  crewSizeNeeded: 1 | 2;
  notes?: string;
}

export interface FinishInput {
  kasusId: string;
  note: string;
  afterToken: string | null;
  actualDurationHours?: number;
  actualCostRp?: number;
}

/**
 * Kontrak yang dibutuhkan layar petugas. Saat ini dipenuhi oleh data tiruan (mock-store);
 * ganti implementasinya dengan panggilan API setelah endpoint staf tersedia (lihat docs/frontend-needs.md).
 */
export interface QueueItem {
  kasusId: string;
  damageType: DamageType;
  addressHint: string | null;
  status: KasusStatus;
  priorityLabel: PriorityLabel;
  priorityScore: number;
  priorityReason: string | null;
  priorityManual: boolean;
  distinctReporters: number;
  possibleDuplicateOf: string | null;
  gpsFlagged: boolean;
  hasAssessment: boolean;
}

export interface WorkerInfo {
  id: string;
  name: string;
  activeTasks: number;
}

export interface CaseLaporan {
  id: string;
  reporterName: string;
  phoneMasked: string;
  description: string;
  createdAt: string;
}

export interface CaseEvidence {
  id: string;
  label: string;
  hidden: boolean;
  mediaKind: MediaKind;
  /** URL bertanda tangan berumur pendek; null bila berkasnya tidak ada di storage. */
  url: string | null;
}

export interface CaseHistoryItem {
  at: string;
  by: string;
  what: string;
  reason: string | null;
}

export interface CoordinatorKasus extends QueueItem {
  lat: number;
  lng: number;
  laporan: CaseLaporan[];
  evidence: CaseEvidence[];
  history: CaseHistoryItem[];
}

export interface PendingSchedule {
  kasusId: string;
  damageType: DamageType;
  addressHint: string | null;
  priorityLabel: PriorityLabel;
  durationHours: number;
  crewSize: 1 | 2;
}

export interface ScheduleBlock {
  kasusId: string;
  workerId: string;
  start: string;
  end: string;
}

export interface StaffApi {
  listTasks(actor: StaffActor): Promise<StaffTask[]>;
  getTask(actor: StaffActor, kasusId: string, kind: TaskKind): Promise<StaffTask | null>;
  submitVerification(actor: StaffActor, input: VerificationInput): Promise<ActionResult<{ distanceMeters: number | null; flagged: boolean }>>;
  submitAssessment(actor: StaffActor, input: AssessmentInput): Promise<ActionResult>;
  startRepair(actor: StaffActor, kasusId: string): Promise<ActionResult>;
  finishRepair(actor: StaffActor, input: FinishInput): Promise<ActionResult>;

  // Koordinator
  listQueue(actor: StaffActor): Promise<QueueItem[]>;
  getCoordinatorKasus(actor: StaffActor, kasusId: string): Promise<CoordinatorKasus | null>;
  listWorkers(actor: StaffActor): Promise<WorkerInfo[]>;
  assignTask(actor: StaffActor, input: { kasusId: string; workerIds: string[]; note?: string }): Promise<ActionResult>;
  listPendingSchedule(actor: StaffActor): Promise<PendingSchedule[]>;
  listScheduleBlocks(actor: StaffActor, dateKey: string): Promise<ScheduleBlock[]>;
  scheduleKasus(actor: StaffActor, input: { kasusId: string; startIso: string; workerIds: string[] }): Promise<ActionResult>;
  overridePriority(actor: StaffActor, input: { kasusId: string; label: PriorityLabel; reason: string }): Promise<ActionResult>;
  changeStatus(actor: StaffActor, input: { kasusId: string; to: KasusStatus; reason: string }): Promise<ActionResult>;
  splitLaporan(actor: StaffActor, input: { kasusId: string; laporanId: string; reason: string }): Promise<ActionResult<{ newKasusId: string }>>;
  /** Gabungkan kasus ini ke kasus yang ditandai AI; semua laporannya pindah ke sana. */
  mergeDuplicate(actor: StaffActor, input: { kasusId: string; reason: string }): Promise<ActionResult<{ targetKasusId: string }>>;
  dismissDuplicate(actor: StaffActor, input: { kasusId: string; reason: string }): Promise<ActionResult>;
  setEvidenceHidden(actor: StaffActor, input: { kasusId: string; evidenceId: string; hidden: boolean }): Promise<ActionResult>;
}
