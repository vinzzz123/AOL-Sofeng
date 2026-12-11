import { z } from 'zod/v4';
import { AI_CONFIG, DAMAGE_TYPE_LABELS, SEVERITY_SCALE } from '@/config/constants';
import type { DamageType, SeverityLevel } from '@/domain/types';
import { PRIVACY_RULE, UNTRUSTED_INPUT_RULE, sanitizeUntrusted } from './shared';

/** Jawaban AI untuk FR-60: hanya bagian bahaya, tebakan keparahan, dan alasan. Skor dihitung kode. */
export const UrgencyAnswerSchema = z.object({
  danger: z.number().int().min(0).max(100),
  severity_guess: z.number().int().min(1).max(4),
  reason: z.string().min(1).max(AI_CONFIG.reasonMaxChars),
});

export type UrgencyAnswer = z.infer<typeof UrgencyAnswerSchema>;

const severityLines = (Object.entries(SEVERITY_SCALE) as Array<[string, { label: string; description: string }]>)
  .map(([level, s]) => `${level} = ${s.label}: ${s.description}`)
  .join('\n');

export const URGENCY_SYSTEM_PROMPT = `You rate hazards in reports of damaged neighbourhood facilities in an Indonesian RT/RW (potholes, dead street lights, blocked drains, piled-up rubbish, fallen trees, broken public facilities). You only fill the JSON fields; code computes the final priority score from your answer, the worker's rating, the number of reporters and the case age.

danger (0-100): how likely the damage is to hurt people or property soon. Raise it for hazards visible in the photos or stated in the text: children or a school nearby, exposed or fallen electric cables, flooding or standing water, darkness on a busy path at night, a deep hole on a main road, a tree leaning over a road or house. Rough bands: 0-25 inconvenience only; 26-50 could cause minor harm; 51-75 likely to cause injury or damage; 76-100 immediate danger to life or a main access cut off.

severity_guess (1-4), using this scale:
${severityLines}

reason: one sentence, at most ${AI_CONFIG.reasonMaxChars} characters, naming the main hazard. Use only numbers that appear in the report facts.

${UNTRUSTED_INPUT_RULE}
${PRIVACY_RULE}`;

export function buildUrgencyText(input: {
  damageType: DamageType;
  description: string;
  severity: SeverityLevel | null;
  distinctReporters: number;
  ageDays: number;
  photoCount: number;
}): string {
  const severityText = input.severity === null ? 'belum diverifikasi' : `${input.severity}/4`;
  return `<laporan>
Jenis kerusakan: ${DAMAGE_TYPE_LABELS[input.damageType]}
Jumlah pelapor berbeda: ${input.distinctReporters}
Umur kasus: ${Math.floor(input.ageDays)} hari
Keparahan dari petugas: ${severityText}
Jumlah foto terlampir: ${input.photoCount}
<deskripsi_warga>
${sanitizeUntrusted(input.description, 2000)}
</deskripsi_warga>
</laporan>`;
}
