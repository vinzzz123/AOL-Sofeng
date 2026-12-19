import type { DamageType } from '@/config/constants';

export type { DamageType };

export type Role = 'public' | 'warga' | 'petugas' | 'koordinator';
export type UserRole = 'warga' | 'petugas' | 'koordinator';
export type StaffRole = 'petugas' | 'koordinator';
export type ActorRole = UserRole | 'system';

export type KasusStatus =
  | 'DILAPORKAN'
  | 'MENUNGGU_VERIFIKASI'
  | 'TERVERIFIKASI'
  | 'DITOLAK'
  | 'DALAM_PENILAIAN'
  | 'DIJADWALKAN'
  | 'DIKERJAKAN'
  | 'SELESAI';

export type SeverityLevel = 1 | 2 | 3 | 4;
export type PriorityLabel = 'P1' | 'P2' | 'P3' | 'P4';
export type PrioritySource = 'ai' | 'baseline' | 'manual';
export type DuplicateFlag = 'none' | 'possible_duplicate' | 'merged';

export type MediaKind = 'photo' | 'video';
export type MediaStage = 'laporan' | 'verifikasi' | 'selesai';
export type SupportedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';
export type SupportedVideoMime = 'video/mp4';
export type SupportedMediaMime = SupportedImageMime | SupportedVideoMime;

// Kolom ai_runs.feature di database masih menerima 'hotspot' dan 'schedule' dari fitur Could yang dibatalkan
// pada review Hari 4; aplikasi tidak lagi menulis nilai itu, jadi migrasi baru tidak diperlukan.
export type AiFeature = 'urgency' | 'duplicate';
export type RateLimitScope = 'report_daily' | 'otp_request';

export interface User {
  id: string;
  phone: string | null;
  email: string | null;
  displayName: string;
  role: UserRole;
  consentAcceptedAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Kasus {
  id: string;
  damageType: DamageType;
  lat: number;
  lng: number;
  addressHint: string | null;
  status: KasusStatus;
  priorityScore: number;
  priorityLabel: PriorityLabel;
  priorityReason: string;
  prioritySource: PrioritySource;
  priorityLockedManual: boolean;
  severity: SeverityLevel | null;
  distinctReporters: number;
  possibleDuplicateOf: string | null;
  duplicateFlag: DuplicateFlag;
  assignedVerifierId: string | null;
  assignedEstimatorId: string | null;
  rejectedReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Laporan {
  id: string;
  kasusId: string;
  reporterId: string;
  damageType: DamageType;
  description: string;
  lat: number;
  lng: number;
  aiSimilarityScore: number | null;
  aiSimilarityReason: string | null;
  mergedFromKasusId: string | null;
  createdAt: string;
}

export interface Bukti {
  id: string;
  kasusId: string;
  laporanId: string | null;
  stage: MediaStage;
  mediaKind: MediaKind;
  mimeType: SupportedMediaMime;
  storagePath: string;
  sizeBytes: number;
  durationSeconds: number | null;
  exifStripped: boolean;
  hiddenByBoss: boolean;
  hiddenReason: string | null;
  uploadedBy: string;
  createdAt: string;
}

export interface Verifikasi {
  id: string;
  kasusId: string;
  petugasId: string;
  arrivedLat: number;
  arrivedLng: number;
  distanceMeters: number;
  gpsWarningFlag: boolean;
  severity: SeverityLevel | null;
  estimatedDurationHours: number | null;
  isValid: boolean;
  rejectedReason: string | null;
  notes: string | null;
  verifiedAt: string;
}

export interface Penilaian {
  id: string;
  kasusId: string;
  petugasId: string;
  estimatedDurationHours: number;
  estimatedCostIdr: number;
  materialsNeeded: string;
  crewSizeNeeded: 1 | 2;
  notes: string | null;
  actualDurationHours: number | null;
  actualCostIdr: number | null;
  assessedAt: string;
}

export interface Jadwal {
  id: string;
  kasusId: string;
  scheduledStart: string;
  scheduledEnd: string;
  fromAiSuggestion: boolean;
  approvedBy: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface JadwalPetugas {
  jadwalId: string;
  petugasId: string;
}

export interface StatusEvent {
  id: string;
  kasusId: string;
  fromStatus: KasusStatus | null;
  toStatus: KasusStatus;
  actorId: string;
  actorRole: ActorRole;
  note: string | null;
  createdAt: string;
}

export interface AiRun {
  id: string;
  feature: AiFeature;
  kasusId: string | null;
  laporanId: string | null;
  model: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  valid: boolean;
  usedFallback: boolean;
  errorCode: string | null;
  createdAt: string;
}

export type AiCorrectionKind =
  | 'priority_override'
  | 'duplicate_merged'
  | 'duplicate_dismissed'
  | 'laporan_split';

/** Koreksi koordinator atas saran AI (FR-44, FR-65). Bukan data publik. */
export interface AiCorrection {
  id: string;
  kind: AiCorrectionKind;
  kasusId: string;
  laporanId: string | null;
  targetKasusId: string | null;
  actorId: string;
  reason: string;
  before: string | null;
  after: string | null;
  createdAt: string;
}

export interface ActiveKasusCandidate {
  kasusId: string;
  damageType: DamageType;
  lat: number;
  lng: number;
  status: KasusStatus;
  priorityScore: number;
  priorityLabel: PriorityLabel;
  distinctReporters: number;
  distanceMeters: number;
  createdAt: string;
}

export interface VerifiedUploadDescriptor {
  storagePath: string;
  stage: MediaStage;
  mediaKind: MediaKind;
  mimeType: SupportedMediaMime;
  sizeBytes: number;
  durationSeconds: number | null;
  exifStripped: boolean;
  uploadedBy: string;
  exp: number;
}

// Public DTOs: dilarang memuat phone, email, actorId, GPS petugas, biaya estimasi, atau bukti tersembunyi

export interface PublicKasusSummary {
  /** Foto kecil untuk kartu daftar (URL bertanda tangan); hanya diisi oleh daftar kasus publik. */
  thumbnailUrl?: string | null;
  id: string;
  damageType: DamageType;
  lat: number;
  lng: number;
  addressHint: string | null;
  status: KasusStatus;
  priorityScore: number;
  priorityLabel: PriorityLabel;
  priorityReason: string;
  severity: SeverityLevel | null;
  distinctReporters: number;
  rejectedReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PublicLaporanItem {
  id: string;
  reporterName: string;
  damageType: DamageType;
  description: string;
  createdAt: string;
}

export interface PublicBuktiItem {
  id: string;
  stage: MediaStage;
  mediaKind: MediaKind;
  mimeType: SupportedMediaMime;
  url: string;
  durationSeconds: number | null;
  createdAt: string;
}

export interface PublicStatusEvent {
  id: string;
  fromStatus: KasusStatus | null;
  toStatus: KasusStatus;
  actorRole: ActorRole;
  note: string | null;
  createdAt: string;
}

export interface PublicVerifikasiSummary {
  severity: SeverityLevel | null;
  estimatedDurationHours: number | null;
  isValid: boolean;
  rejectedReason: string | null;
  notes: string | null;
  verifiedAt: string;
}

export interface PublicPenilaianSummary {
  estimatedDurationHours: number;
  materialsNeeded: string;
  crewSizeNeeded: 1 | 2;
  notes: string | null;
  assessedAt: string;
}

export interface PublicJadwalSummary {
  scheduledStart: string;
  scheduledEnd: string;
  createdAt: string;
}

export interface PublicKasusDetail extends PublicKasusSummary {
  reports: PublicLaporanItem[];
  evidence: PublicBuktiItem[];
  timeline: PublicStatusEvent[];
  verificationSummary: PublicVerifikasiSummary | null;
  assessmentSummary: PublicPenilaianSummary | null;
  scheduleSummary: PublicJadwalSummary | null;
}

export interface MyLaporanItem {
  laporanId: string;
  kasusId: string;
  damageType: DamageType;
  description: string;
  lat: number;
  lng: number;
  createdAt: string;
  kasusStatus: KasusStatus;
  priorityLabel: PriorityLabel;
  distinctReporters: number;
  wasMerged: boolean;
  possibleDuplicateOf: string | null;
  evidenceCount: number;
  thumbnailUrl?: string | null;
}
