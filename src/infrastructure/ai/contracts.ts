import type { DuplicateAnswer, DuplicateVerdict } from '@/domain/duplicate-verdict';
import type {
  ActiveKasusCandidate,
  DamageType,
  PriorityLabel,
  PrioritySource,
  SeverityLevel,
} from '@/domain/types';

export type { DuplicateVerdict };

/** Data panggilan yang dicatat ke ai_runs (FR-66), tanpa foto atau data pribadi. */
export interface AiCallMeta {
  model: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  /** true bila hasil berasal dari kode, bukan dari jawaban AI. */
  usedFallback: boolean;
  /** false bila AI menjawab tetapi jawabannya tidak lolos skema atau aturan. */
  valid: boolean;
  /** Alasan fallback, mis. AI_TIMEOUT, AI_INVALID_ANSWER, AI_BUDGET_EXCEEDED, NUMBER_CHECK_FAILED. */
  errorCode: string | null;
}

export interface ScoreUrgencyInput {
  kasusId: string;
  damageType: DamageType;
  description: string;
  /** Rating petugas setelah verifikasi; null sebelum verifikasi. */
  severity: SeverityLevel | null;
  distinctReporters: number;
  createdAt: string;
  /** Path foto (bukan video) di bucket media, sudah tanpa EXIF dan tanpa foto yang disembunyikan. */
  evidencePaths?: string[];
}

export interface ScoreUrgencyResult extends AiCallMeta {
  score: number;
  label: PriorityLabel;
  reason: string;
  source: Exclude<PrioritySource, 'manual'>;
  dangerScore: number;
  estimatedSeverity: SeverityLevel;
}

/** Kandidat kasus aktif beserta konteks pembanding (deskripsi laporan pertama, satu foto). */
export type DuplicateCandidateContext = ActiveKasusCandidate & {
  description?: string | null;
  evidencePaths?: string[];
};

export interface CheckDuplicateInput {
  laporanId: string;
  damageType: DamageType;
  description: string;
  lat: number;
  lng: number;
  evidencePaths?: string[];
  /** Urut dari yang terdekat. */
  candidates: DuplicateCandidateContext[];
}

export interface CheckDuplicateResult extends AiCallMeta {
  verdict: DuplicateVerdict;
  kasusId: string | null;
  confidence: number;
  reason: string;
  aiAnswer: DuplicateAnswer | null;
}

export interface AiService {
  scoreUrgency(input: ScoreUrgencyInput): Promise<ScoreUrgencyResult>;
  checkDuplicate(input: CheckDuplicateInput): Promise<CheckDuplicateResult>;
}
