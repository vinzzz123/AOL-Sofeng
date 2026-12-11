import { z } from 'zod/v4';
import type { ExplainScheduleInput } from '../contracts';
import { PRIVACY_RULE } from './shared';

export const SCHEDULE_EXPLANATION_MAX_CHARS = 600;

/** Jawaban AI untuk FR-64: hanya penjelasan; rencananya dibuat algoritma greedy di kode. */
export const ScheduleExplanationSchema = z.object({
  explanation: z.string().min(1).max(SCHEDULE_EXPLANATION_MAX_CHARS),
});

export const SCHEDULE_EXPLANATION_SYSTEM_PROMPT = `You explain a proposed repair schedule to the RW coordinator. A fixed rule built the plan: highest priority score first, then shorter jobs, each placed in the earliest free slot within working hours, with no worker booked twice and 2-person jobs only where both workers are free. Nothing is booked until the coordinator approves.

Write 2 to 4 sentences, at most ${SCHEDULE_EXPLANATION_MAX_CHARS} characters, that explain why the jobs are in this order and mention any job that could not be placed and why. Use only the numbers, case IDs, worker names and times given in the plan. Do not add reasons that are not in the plan.
${PRIVACY_RULE.replace('personal names, ', '')}`;

/** Fakta rencana dalam bentuk teks; angka di teks ini menjadi daftar angka yang boleh dipakai AI. */
export function buildScheduleFactsText(input: ExplainScheduleInput): string {
  const planned = input.planned
    .map(
      (p) =>
        `${p.rank}. ${p.kasusId} | ${p.damageTypeLabel} | ${p.priorityLabel} skor ${p.priorityScore} | ${p.durationHours} jam | ${p.crewSize} petugas (${p.workerNames.join(' & ')}) | ${p.slotLabel}`,
    )
    .join('\n');
  const unplaced = input.unplaced.map((u) => `- ${u.kasusId}: ${u.reason}`).join('\n');
  return `<rencana>
${planned || '(tidak ada kasus yang terjadwal)'}
</rencana>
<tidak_terjadwal>
${unplaced || '(tidak ada)'}
</tidak_terjadwal>`;
}
