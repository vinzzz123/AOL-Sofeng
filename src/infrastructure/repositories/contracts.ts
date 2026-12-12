import type {
  ActiveKasusCandidate,
  ActorRole,
  AiCorrection,
  AiCorrectionKind,
  AiFeature,
  AiRun,
  Bukti,
  DamageType,
  DuplicateFlag,
  Kasus,
  KasusStatus,
  Laporan,
  MediaKind,
  MediaStage,
  MyLaporanItem,
  PriorityLabel,
  PrioritySource,
  PublicKasusDetail,
  PublicKasusSummary,
  RateLimitScope,
  StaffRole,
  StatusEvent,
  SupportedMediaMime,
  User,
} from '@/domain/types';
import type { HotspotCluster } from '@/domain/hotspot';

export interface CreateKasusInput {
  damageType: DamageType;
  lat: number;
  lng: number;
  addressHint?: string | null;
  priorityScore?: number;
  priorityLabel?: PriorityLabel;
  priorityReason?: string;
  prioritySource?: PrioritySource;
  possibleDuplicateOf?: string | null;
  duplicateFlag?: DuplicateFlag;
}

export interface CreateLaporanInput {
  kasusId: string;
  reporterId: string;
  damageType: DamageType;
  description: string;
  lat: number;
  lng: number;
  aiSimilarityScore?: number | null;
  aiSimilarityReason?: string | null;
  mergedFromKasusId?: string | null;
}

export interface CreateBuktiInput {
  kasusId: string;
  laporanId?: string | null;
  stage: MediaStage;
  mediaKind: MediaKind;
  mimeType: SupportedMediaMime;
  storagePath: string;
  sizeBytes: number;
  durationSeconds?: number | null;
  exifStripped: boolean;
  uploadedBy: string;
}

export interface CreateStatusEventInput {
  kasusId: string;
  fromStatus: KasusStatus | null;
  toStatus: KasusStatus;
  actorId: string;
  actorRole: ActorRole;
  note?: string | null;
}

export interface LinkLaporanMeta {
  similarityScore?: number;
  reason?: string;
  actorId?: string;
}

export interface SetPriorityOptions {
  forceManual?: boolean;
}

export interface SetPriorityResult {
  updated: boolean;
  skipReason?: string;
}

export interface ListPublicKasusFilter {
  status?: KasusStatus | 'active';
  damageType?: DamageType;
  priority?: PriorityLabel;
  page?: number;
  pageSize?: number;
}

/** Nomor HP sudah terhubung ke akun lain (unik di public.users). */
export class PhoneInUseError extends Error {
  constructor() {
    super('PHONE_IN_USE');
    this.name = 'PhoneInUseError';
  }
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface KasusRepository {
  createKasus(input: CreateKasusInput): Promise<Kasus>;
  createLaporan(input: CreateLaporanInput): Promise<Laporan>;
  addBukti(input: CreateBuktiInput): Promise<Bukti>;
  addStatusEvent(input: CreateStatusEventInput): Promise<StatusEvent>;

  // Kontrak Day 1 yang dipakai modul AI Vincent & alur laporan
  findActiveKasusNear(
    lat: number,
    lng: number,
    radiusM: number,
    damageTypes?: readonly DamageType[],
    limit?: number,
  ): Promise<ActiveKasusCandidate[]>;
  linkLaporan(laporanId: string, kasusId: string, meta?: LinkLaporanMeta): Promise<string>;
  unlinkLaporan(laporanId: string, actorId: string, reason: string): Promise<string>;
  setPriority(
    kasusId: string,
    score: number,
    label: PriorityLabel,
    reason: string,
    source: PrioritySource,
    options?: SetPriorityOptions,
  ): Promise<SetPriorityResult>;

  markPossibleDuplicate(kasusId: string, targetKasusId: string): Promise<void>;
  /** Koordinator memutuskan kasus bukan duplikat: tanda kemungkinan duplikat dihapus. */
  clearPossibleDuplicate(kasusId: string): Promise<void>;
  getKasusById(kasusId: string): Promise<Kasus | null>;
  getLaporanById(laporanId: string): Promise<Laporan | null>;
  listLaporanByKasusId(kasusId: string): Promise<Laporan[]>;
  listBuktiByKasusId(kasusId: string, includeHidden?: boolean): Promise<Bukti[]>;
  findUsedStoragePaths?(storagePaths: readonly string[]): Promise<string[]>;
  rollbackReportCreation?(ids: { kasusId: string; laporanId?: string }): Promise<void>;

  listPublicKasus(filter?: ListPublicKasusFilter): Promise<PaginatedResult<PublicKasusSummary>>;
  getPublicKasusDetail(kasusId: string): Promise<PublicKasusDetail | null>;
  listLaporanByReporter(reporterId: string): Promise<MyLaporanItem[]>;

  getUserById(userId: string): Promise<User | null>;
  upsertWargaProfile(input: {
    id: string;
    phone: string;
    displayName?: string | null;
    consentAcceptedAt: string;
  }): Promise<User>;
  createStaffProfile(input: {
    id: string;
    email: string;
    phone?: string | null;
    displayName: string;
    role: StaffRole;
  }): Promise<User>;
}

export interface LogAiRunInput {
  feature: AiFeature;
  kasusId?: string | null;
  laporanId?: string | null;
  model: string;
  latencyMs: number;
  inputTokens?: number;
  outputTokens?: number;
  estimatedCostUsd?: number;
  valid: boolean;
  usedFallback?: boolean;
  errorCode?: string | null;
}

export interface AiRunRepository {
  logAiRun(input: LogAiRunInput): Promise<AiRun>;
  listAiRunsByKasus(kasusId: string): Promise<AiRun[]>;
  /** Total estimated_cost_usd sejak waktu tertentu, untuk batas biaya harian (FR-66). */
  sumEstimatedCostSince(sinceIso: string): Promise<number>;
}

export interface LogAiCorrectionInput {
  kind: AiCorrectionKind;
  kasusId: string;
  laporanId?: string | null;
  targetKasusId?: string | null;
  actorId: string;
  reason: string;
  before?: string | null;
  after?: string | null;
}

/**
 * Sumber klaster titik rawan (FR-62/FR-63, Could). Implementasi Supabase (Yoseffino): ST_ClusterDBSCAN
 * pada kasus sejak `sinceIso`, ditambah waktu SELESAI dari status_events. Hitungan waktunya ada di domain/hotspot.ts.
 */
export interface HotspotSource {
  listHotspotClusters(sinceIso: string): Promise<HotspotCluster[]>;
}

/** Log koreksi koordinator atas hasil AI (FR-65, NFR-08): siapa, kapan, alasan, sebelum dan sesudah. */
export interface AiCorrectionRepository {
  logCorrection(input: LogAiCorrectionInput): Promise<AiCorrection>;
  listCorrectionsByKasus(kasusId: string): Promise<AiCorrection[]>;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  count: number;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimitRepository {
  countInWindow(scope: RateLimitScope, subjectKey: string, windowMs: number): Promise<number>;
  getLatestEventAt(scope: RateLimitScope, subjectKey: string): Promise<string | null>;
  recordEvent(scope: RateLimitScope, subjectKey: string): Promise<void>;
}
