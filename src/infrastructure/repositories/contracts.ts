import type {
  ActiveKasusCandidate,
  ActorRole,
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
