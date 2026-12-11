import { SCHEDULE_SUGGESTION, WORKING_HOURS } from '@/config/constants';
import type { PriorityLabel } from './types';
import { jakartaDate, jakartaParts, validateSlot, type Slot } from './schedule';

/** Kasus yang sudah dinilai dan menunggu jadwal (DALAM_PENILAIAN dengan penilaian). */
export interface PlanningJob {
  kasusId: string;
  priorityScore: number;
  priorityLabel: PriorityLabel;
  durationHours: number;
  crewSize: 1 | 2;
}

export interface PlannedJob {
  kasusId: string;
  workerIds: string[];
  start: Date;
  end: Date;
}

export interface UnplacedJob {
  kasusId: string;
  reason: string;
}

export interface ScheduleSuggestion {
  planned: PlannedJob[];
  unplaced: UnplacedJob[];
}

export interface SuggestScheduleInput {
  jobs: readonly PlanningJob[];
  workerIds: readonly string[];
  existing: readonly Slot[];
  from: Date;
  horizonDays?: number;
  stepMinutes?: number;
}

/** Urutan greedy FR-64: prioritas tertinggi dulu, lalu durasi terpendek, lalu ID agar hasil stabil. */
export function orderJobs(jobs: readonly PlanningJob[]): PlanningJob[] {
  return [...jobs].sort(
    (a, b) =>
      b.priorityScore - a.priorityScore ||
      a.durationHours - b.durationHours ||
      a.kasusId.localeCompare(b.kasusId),
  );
}

function firstStepAtOrAfter(from: Date, stepMinutes: number): Date {
  const stepMs = stepMinutes * 60 * 1000;
  return new Date(Math.ceil(from.getTime() / stepMs) * stepMs);
}

function workerSets(workerIds: readonly string[], crewSize: 1 | 2, load: Map<string, number>): string[][] {
  // Petugas dengan beban jam paling sedikit dicoba lebih dulu agar pekerjaan terbagi rata.
  const byLoad = [...workerIds].sort((a, b) => (load.get(a) ?? 0) - (load.get(b) ?? 0) || a.localeCompare(b));
  if (crewSize === 1) return byLoad.map((id) => [id]);
  const pairs: string[][] = [];
  for (let i = 0; i < byLoad.length; i += 1) {
    for (let j = i + 1; j < byLoad.length; j += 1) {
      pairs.push([byLoad[i]!, byLoad[j]!]);
    }
  }
  return pairs;
}

function nextWorkdayStart(after: Date): Date {
  // Lompat ke jam mulai kerja hari berikutnya agar pencarian tidak memeriksa jam malam satu per satu.
  const { dateKey } = jakartaParts(after);
  const nextDay = new Date(jakartaDate(dateKey, WORKING_HOURS.startHour).getTime() + 24 * 3600 * 1000);
  return nextDay;
}

/**
 * Saran jadwal greedy (FR-64): setiap kasus, sesuai urutan, ditaruh di slot kosong paling awal
 * yang lolos aturan FR-43. Tidak ada yang tersimpan sampai koordinator menyetujui.
 */
export function suggestSchedule(input: SuggestScheduleInput): ScheduleSuggestion {
  const horizonDays = input.horizonDays ?? SCHEDULE_SUGGESTION.horizonDays;
  const stepMinutes = input.stepMinutes ?? SCHEDULE_SUGGESTION.stepMinutes;
  const horizonEnd = input.from.getTime() + horizonDays * 24 * 3600 * 1000;
  const stepMs = stepMinutes * 60 * 1000;
  const maxHoursPerDay = WORKING_HOURS.endHour - WORKING_HOURS.startHour;

  const booked: Slot[] = [...input.existing];
  const load = new Map<string, number>();
  const planned: PlannedJob[] = [];
  const unplaced: UnplacedJob[] = [];

  for (const job of orderJobs(input.jobs)) {
    if (!(job.durationHours > 0)) {
      unplaced.push({ kasusId: job.kasusId, reason: 'Durasi pekerjaan belum diketahui' });
      continue;
    }
    if (job.durationHours > maxHoursPerDay) {
      unplaced.push({ kasusId: job.kasusId, reason: `Durasi ${job.durationHours} jam melebihi satu hari kerja; perlu dibagi` });
      continue;
    }
    if (input.workerIds.length < job.crewSize) {
      unplaced.push({ kasusId: job.kasusId, reason: `Butuh ${job.crewSize} petugas, hanya ada ${input.workerIds.length}` });
      continue;
    }

    let placement: PlannedJob | null = null;
    let t = firstStepAtOrAfter(input.from, stepMinutes);
    while (placement === null && t.getTime() < horizonEnd) {
      const { hour } = jakartaParts(t);
      if (hour >= WORKING_HOURS.endHour) {
        t = nextWorkdayStart(t);
        continue;
      }
      for (const workerIds of workerSets(input.workerIds, job.crewSize, load)) {
        const check = validateSlot({
          start: t,
          durationHours: job.durationHours,
          crewSize: job.crewSize,
          workerIds,
          existing: booked,
        });
        if (check.ok) {
          placement = { kasusId: job.kasusId, workerIds, start: t, end: check.end };
          break;
        }
      }
      t = new Date(t.getTime() + stepMs);
    }

    if (placement === null) {
      unplaced.push({ kasusId: job.kasusId, reason: `Tidak ada slot kosong dalam ${horizonDays} hari ke depan` });
      continue;
    }

    planned.push(placement);
    for (const workerId of placement.workerIds) {
      booked.push({ kasusId: placement.kasusId, workerId, start: placement.start, end: placement.end });
      load.set(workerId, (load.get(workerId) ?? 0) + job.durationHours);
    }
  }

  return { planned, unplaced };
}
