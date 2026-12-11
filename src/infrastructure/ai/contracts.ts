import type { DuplicateAnswer, DuplicateVerdict } from '@/domain/duplicate-verdict';
import type { HotspotFacts } from '@/domain/hotspot';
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

/** Fakta rencana jadwal yang dihitung kode; AI hanya menjelaskan urutannya (FR-64). */
export interface ScheduleExplanationItem {
  rank: number;
  kasusId: string;
  damageTypeLabel: string;
  priorityLabel: PriorityLabel;
  priorityScore: number;
  durationHours: number;
  crewSize: 1 | 2;
  workerNames: string[];
  /** Mis. "Senin 15/12 08.00-10.00 WIB". */
  slotLabel: string;
}

export interface ExplainScheduleInput {
  planned: ScheduleExplanationItem[];
  unplaced: Array<{ kasusId: string; reason: string }>;
}

export interface ExplainScheduleResult extends AiCallMeta {
  /** null bila AI gagal: rencana tetap tampil tanpa penjelasan. */
  text: string | null;
}

export interface SummariseHotspotsInput {
  hotspots: HotspotFacts[];
}

export interface HotspotSummaryItem {
  clusterId: string;
  headline: string;
  summary: string;
  /** Saran AI, ditandai sebagai saran; null bila tidak ada atau ringkasan dari kode. */
  suggestion: string | null;
  source: 'ai' | 'code';
}

export interface SummariseHotspotsResult extends AiCallMeta {
  items: HotspotSummaryItem[];
}

export interface AiService {
  scoreUrgency(input: ScoreUrgencyInput): Promise<ScoreUrgencyResult>;
  checkDuplicate(input: CheckDuplicateInput): Promise<CheckDuplicateResult>;
  explainSchedule(input: ExplainScheduleInput): Promise<ExplainScheduleResult>;
  summariseHotspots(input: SummariseHotspotsInput): Promise<SummariseHotspotsResult>;
}
