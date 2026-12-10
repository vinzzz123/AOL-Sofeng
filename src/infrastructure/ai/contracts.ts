import type {
  ActiveKasusCandidate,
  DamageType,
  PriorityLabel,
  PrioritySource,
  SeverityLevel,
} from '@/domain/types';

export interface ScoreUrgencyInput {
  kasusId: string;
  damageType: DamageType;
  description: string;
  severity: SeverityLevel | null;
  distinctReporters: number;
  createdAt: string;
  evidencePaths?: string[];
}

export interface ScoreUrgencyResult {
  score: number;
  label: PriorityLabel;
  reason: string;
  source: Exclude<PrioritySource, 'manual'>;
  dangerScore: number;
  estimatedSeverity: SeverityLevel;
  model: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  usedFallback: boolean;
}

export interface CheckDuplicateInput {
  laporanId: string;
  damageType: DamageType;
  description: string;
  lat: number;
  lng: number;
  evidencePaths?: string[];
  candidates: ActiveKasusCandidate[];
}

export type DuplicateVerdict = 'merge' | 'possible' | 'new';

export interface CheckDuplicateResult {
  verdict: DuplicateVerdict;
  kasusId: string | null;
  confidence: number;
  reason: string;
  model: string;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  usedFallback: boolean;
}

export interface AiService {
  scoreUrgency(input: ScoreUrgencyInput): Promise<ScoreUrgencyResult>;
  checkDuplicate(input: CheckDuplicateInput): Promise<CheckDuplicateResult>;
}
