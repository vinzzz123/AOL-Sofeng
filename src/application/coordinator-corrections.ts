import { isActiveStatus } from '@/domain/status';
import type { Kasus, PriorityLabel, User } from '@/domain/types';
import { scoreForManualLabel } from '@/domain/urgency';
import type { AiService } from '@/infrastructure/ai/contracts';
import { triggerAiRescore } from '@/infrastructure/ai/hooks';
import type {
  AiCorrectionRepository,
  AiRunRepository,
  KasusRepository,
} from '@/infrastructure/repositories/contracts';
import { requireRole } from './auth';
import { AppError } from './errors';

/**
 * Koreksi koordinator atas hasil AI (FR-44, FR-65). Setiap koreksi wajib beralasan dan dicatat
 * ke ai_corrections; prioritas manual dikunci sehingga AI tidak pernah menimpanya.
 */

export interface CorrectionDeps {
  repo: KasusRepository;
  aiRuns: AiRunRepository;
  corrections: AiCorrectionRepository;
  aiService?: AiService;
  /** Hitung ulang prioritas di latar belakang (after() di route); bawaan: jalan tanpa ditunggu. */
  scheduleBackground?: (task: () => Promise<void>) => void;
}

export const CORRECTION_REASON_MIN = 3;
export const CORRECTION_REASON_MAX = 500;

function requireKoordinator(actor: User): void {
  requireRole(actor, ['koordinator']);
}

function requireReason(reason: string): string {
  const clean = reason.trim();
  if (clean.length < CORRECTION_REASON_MIN || clean.length > CORRECTION_REASON_MAX) {
    throw new AppError(
      'REASON_REQUIRED',
      400,
      `Alasan koreksi wajib diisi (${CORRECTION_REASON_MIN}-${CORRECTION_REASON_MAX} karakter)`,
    );
  }
  return clean;
}

async function requireKasus(repo: KasusRepository, kasusId: string): Promise<Kasus> {
  const kasus = await repo.getKasusById(kasusId);
  if (!kasus) {
    throw new AppError('KASUS_NOT_FOUND', 404, `Kasus ${kasusId} tidak ditemukan`);
  }
  return kasus;
}

function rescoreInBackground(kasusIds: string[], deps: CorrectionDeps): void {
  const task = async (): Promise<void> => {
    for (const kasusId of kasusIds) {
      try {
        await triggerAiRescore({ kasusId, deps: { repo: deps.repo, aiRuns: deps.aiRuns, aiService: deps.aiService } });
      } catch {
        // NFR-07: kegagalan hitung ulang tidak membatalkan koreksi yang sudah tersimpan
      }
    }
  };
  if (deps.scheduleBackground) {
    deps.scheduleBackground(task);
  } else {
    void task();
  }
}

function describePriority(kasus: Pick<Kasus, 'priorityLabel' | 'priorityScore' | 'prioritySource'>): string {
  return `${kasus.priorityLabel} (skor ${kasus.priorityScore}, ${kasus.prioritySource})`;
}

export async function overridePriorityUseCase(
  input: { actor: User; kasusId: string; label: PriorityLabel; reason: string },
  deps: CorrectionDeps,
): Promise<{ kasusId: string; label: PriorityLabel; score: number }> {
  requireKoordinator(input.actor);
  const reason = requireReason(input.reason);
  const kasus = await requireKasus(deps.repo, input.kasusId);

  const score = scoreForManualLabel(kasus.priorityScore, input.label);
  // Alasan ini menjadi priority_reason yang tampil publik, sama seperti catatan perubahan status.
  await deps.repo.setPriority(kasus.id, score, input.label, reason, 'manual');
  await deps.corrections.logCorrection({
    kind: 'priority_override',
    kasusId: kasus.id,
    actorId: input.actor.id,
    reason,
    before: describePriority(kasus),
    after: describePriority({ priorityLabel: input.label, priorityScore: score, prioritySource: 'manual' }),
  });

  return { kasusId: kasus.id, label: input.label, score };
}

export async function confirmDuplicateMergeUseCase(
  input: { actor: User; kasusId: string; targetKasusId?: string | null; reason: string },
  deps: CorrectionDeps,
): Promise<{ kasusId: string; targetKasusId: string; mergedLaporanIds: string[] }> {
  requireKoordinator(input.actor);
  const reason = requireReason(input.reason);
  const kasus = await requireKasus(deps.repo, input.kasusId);

  const targetKasusId = input.targetKasusId ?? kasus.possibleDuplicateOf;
  if (!targetKasusId) {
    throw new AppError('NO_DUPLICATE_TARGET', 400, 'Pilih kasus tujuan penggabungan');
  }
  if (targetKasusId === kasus.id) {
    throw new AppError('INVALID_DUPLICATE_TARGET', 400, 'Kasus tidak bisa digabung ke dirinya sendiri');
  }
  const target = await requireKasus(deps.repo, targetKasusId);
  if (!isActiveStatus(kasus.status) || !isActiveStatus(target.status)) {
    throw new AppError('KASUS_CLOSED', 409, 'Kasus yang sudah selesai atau ditolak tidak bisa digabung');
  }

  const laporanList = await deps.repo.listLaporanByKasusId(kasus.id);
  const mergedLaporanIds: string[] = [];
  for (const laporan of laporanList) {
    await deps.repo.linkLaporan(laporan.id, target.id, { actorId: input.actor.id, reason });
    mergedLaporanIds.push(laporan.id);
  }

  await deps.corrections.logCorrection({
    kind: 'duplicate_merged',
    kasusId: kasus.id,
    targetKasusId: target.id,
    actorId: input.actor.id,
    reason,
    before: `${kasus.id} terpisah (${laporanList.length} laporan)`,
    after: `digabung ke ${target.id}`,
  });

  // Jumlah pelapor kasus tujuan berubah, jadi prioritasnya dihitung ulang (FR-60)
  rescoreInBackground([target.id], deps);
  return { kasusId: kasus.id, targetKasusId: target.id, mergedLaporanIds };
}

export async function dismissDuplicateUseCase(
  input: { actor: User; kasusId: string; reason: string },
  deps: CorrectionDeps,
): Promise<{ kasusId: string }> {
  requireKoordinator(input.actor);
  const reason = requireReason(input.reason);
  const kasus = await requireKasus(deps.repo, input.kasusId);
  if (!kasus.possibleDuplicateOf) {
    throw new AppError('NOT_POSSIBLE_DUPLICATE', 409, `Kasus ${kasus.id} tidak ditandai kemungkinan duplikat`);
  }

  await deps.repo.clearPossibleDuplicate(kasus.id);
  await deps.corrections.logCorrection({
    kind: 'duplicate_dismissed',
    kasusId: kasus.id,
    targetKasusId: kasus.possibleDuplicateOf,
    actorId: input.actor.id,
    reason,
    before: `kemungkinan duplikat dari ${kasus.possibleDuplicateOf}`,
    after: 'kasus terpisah',
  });
  return { kasusId: kasus.id };
}

export async function splitLaporanUseCase(
  input: { actor: User; kasusId: string; laporanId: string; reason: string },
  deps: CorrectionDeps,
): Promise<{ kasusId: string; laporanId: string; newKasusId: string }> {
  requireKoordinator(input.actor);
  const reason = requireReason(input.reason);
  const kasus = await requireKasus(deps.repo, input.kasusId);
  const laporan = await deps.repo.getLaporanById(input.laporanId);
  if (!laporan || laporan.kasusId !== kasus.id) {
    throw new AppError('LAPORAN_NOT_IN_KASUS', 404, `Laporan ${input.laporanId} bukan bagian dari kasus ${kasus.id}`);
  }

  let newKasusId: string;
  try {
    newKasusId = await deps.repo.unlinkLaporan(laporan.id, input.actor.id, reason);
  } catch (err) {
    // Mis. laporan satu-satunya pada kasus: tidak ada yang bisa dipisahkan
    throw new AppError('SPLIT_NOT_ALLOWED', 409, err instanceof Error ? err.message : 'Laporan tidak bisa dipisahkan');
  }

  await deps.corrections.logCorrection({
    kind: 'laporan_split',
    kasusId: kasus.id,
    laporanId: laporan.id,
    targetKasusId: newKasusId,
    actorId: input.actor.id,
    reason,
    before: `${laporan.id} di ${kasus.id}`,
    after: `${laporan.id} di ${newKasusId}`,
  });

  rescoreInBackground([kasus.id, newKasusId], deps);
  return { kasusId: kasus.id, laporanId: laporan.id, newKasusId };
}
