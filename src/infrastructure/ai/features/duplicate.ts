import { z } from 'zod/v4';
import { AI_CONFIG, DAMAGE_TYPE_LABELS } from '@/config/constants';
import type { DamageType, KasusStatus } from '@/domain/types';
import { PRIVACY_RULE, UNTRUSTED_INPUT_RULE, sanitizeUntrusted } from './shared';

/** Jawaban AI untuk FR-61. Kode yang memutuskan merge/possible/new lewat tabel keputusan. */
export const DuplicateAnswerSchema = z.object({
  answer: z.enum(['same', 'unclear', 'different']),
  confidence: z.enum(['high', 'medium', 'low']),
  matched_kasus_id: z.string().nullable(),
  reason: z.string().min(1).max(AI_CONFIG.reasonMaxChars),
});

export type DuplicateAnswerPayload = z.infer<typeof DuplicateAnswerSchema>;

export const DUPLICATE_SYSTEM_PROMPT = `You decide whether a new resident report shows the same physical damage as one of the nearby open cases. Code applies your answer with fixed rules, and a coordinator reviews anything that is not clear.

answer:
- same: the same physical damage (the same hole, light pole, drain or tree), even if photographed from another angle or described in other words.
- different: clearly another object or problem, for example a different hole further along the same street or a different light pole.
- unclear: the evidence is not enough to tell.
confidence: high only when photos or concrete details clearly match; otherwise medium or low.
matched_kasus_id: the candidate ID (format KS-0000) you mean for same or unclear, copied exactly from the candidate list; null for different. Never use an ID that is not in the list.
reason: one sentence, at most ${AI_CONFIG.reasonMaxChars} characters, saying what matches or differs.

${UNTRUSTED_INPUT_RULE}
${PRIVACY_RULE}`;

export function buildNewReportText(input: { damageType: DamageType; description: string; photoCount: number }): string {
  return `<laporan_baru>
Jenis kerusakan: ${DAMAGE_TYPE_LABELS[input.damageType]}
Jumlah foto: ${input.photoCount} (foto laporan baru ada tepat sebelum teks ini)
<deskripsi_warga>
${sanitizeUntrusted(input.description, 2000)}
</deskripsi_warga>
</laporan_baru>`;
}

export function buildCandidateText(candidate: {
  kasusId: string;
  damageType: DamageType;
  status: KasusStatus;
  distanceMeters: number;
  distinctReporters: number;
  description: string | null;
  hasPhoto: boolean;
}): string {
  const description = candidate.description
    ? sanitizeUntrusted(candidate.description, AI_CONFIG.candidateDescriptionMaxChars)
    : '(tidak ada deskripsi)';
  return `<kandidat id="${candidate.kasusId}">
Jenis kerusakan: ${DAMAGE_TYPE_LABELS[candidate.damageType]}
Jarak dari laporan baru: ${Math.round(candidate.distanceMeters)} m
Status: ${candidate.status}
Jumlah pelapor: ${candidate.distinctReporters}
Foto: ${candidate.hasPhoto ? 'ada, tepat setelah teks ini' : 'tidak ada'}
<deskripsi_warga>
${description}
</deskripsi_warga>
</kandidat>`;
}
