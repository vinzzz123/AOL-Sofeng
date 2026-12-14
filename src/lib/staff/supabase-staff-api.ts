import { after } from 'next/server';
import { maskPhoneNumber } from '@/application/auth';
import { confirmDuplicateMergeUseCase, dismissDuplicateUseCase, overridePriorityUseCase, splitLaporanUseCase, type CorrectionDeps } from '@/application/coordinator-corrections';
import { isAppError } from '@/application/errors';
import {
  assignTaskUseCase,
  changeStatusUseCase,
  finishRepairUseCase,
  scheduleKasusUseCase,
  setEvidenceHiddenUseCase,
  startRepairUseCase,
  submitAssessmentUseCase,
  submitVerificationUseCase,
  type StaffActorRef,
  type StaffWorkflowDeps,
} from '@/application/staff-workflow';
import { isValidDateKey, jakartaDate, jakartaParts } from '@/domain/schedule';
import type { AiCorrectionKind, Bukti, KasusStatus, MediaStage, PriorityLabel, User } from '@/domain/types';
import { createServerDeps } from '@/app/api/_lib/http';
import type { StaffKasusRecord } from '@/infrastructure/repositories/staff-contracts';
import { SupabaseStaffRepository } from '@/infrastructure/repositories/supabase-staff-repository';
import type { ActionResult, CaseEvidence, CaseHistoryItem, QueueItem, StaffActor, StaffApi, StaffTask, TaskKind } from './types';

/** Batas kasus aktif yang dibaca sekaligus; cukup untuk satu RW, dan antrean tetap satu kueri. */
const OPEN_CASES_LIMIT = 500;
const PRIORITY_ORDER: PriorityLabel[] = ['P1', 'P2', 'P3', 'P4'];
const STAGE_LABEL: Record<MediaStage, string> = { laporan: 'Foto laporan', verifikasi: 'Foto verifikasi', selesai: 'Foto sesudah' };
const CORRECTION_LABEL: Record<AiCorrectionKind, string> = {
  priority_override: 'Mengubah prioritas',
  duplicate_merged: 'Menggabungkan kasus duplikat',
  duplicate_dismissed: 'Menandai bukan duplikat',
  laporan_split: 'Memisahkan laporan',
};

function deps() {
  const server = createServerDeps();
  const scheduleBackground = (task: () => Promise<void>) => after(task);
  const staff = new SupabaseStaffRepository(server.adminClient);
  const workflow: StaffWorkflowDeps = { staff, repo: server.repo, aiRuns: server.aiRuns, aiService: server.aiService, scheduleBackground };
  const corrections: CorrectionDeps = { repo: server.repo, aiRuns: server.aiRuns, corrections: server.corrections, aiService: server.aiService, scheduleBackground };
  return { staff, repo: server.repo, correctionRepo: server.corrections, workflow, corrections };
}

// Aktor selalu ditulis terakhir saat menggabungkan input: kolom "actor" dari input (data dari browser lewat server
// action) tidak boleh menimpa aktor yang diambil requireStaff dari sesi.

/** Use case koreksi memakai User; aktor staf sudah diambil dari profil asli oleh requireStaff. */
function asUser(actor: StaffActor): User {
  return { id: actor.id, role: actor.role, displayName: actor.displayName, phone: null, email: null, consentAcceptedAt: null, isActive: true, createdAt: '', updatedAt: '' };
}

const asRef = (actor: StaffActor): StaffActorRef => ({ id: actor.id, role: actor.role, displayName: actor.displayName });

/** AppError menjadi pesan untuk layar; galat sistem dicatat dan diganti pesan umum. */
async function run<T>(action: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await action() };
  } catch (err) {
    if (isAppError(err)) return { ok: false, error: err.message };
    console.error('[staff-api]', err);
    return { ok: false, error: 'Terjadi kesalahan di server. Coba lagi sebentar lagi.' };
  }
}

/** Tindakan tanpa data balikan: ActionResult<undefined> seperti kontrak StaffApi. */
function runVoid(action: () => Promise<unknown>): Promise<ActionResult> {
  return run(async () => {
    await action();
    return undefined;
  });
}

function taskKindFor(record: StaffKasusRecord, actorId: string): TaskKind | null {
  const { kasus } = record;
  if (kasus.status === 'MENUNGGU_VERIFIKASI' && kasus.assignedVerifierId === actorId) return 'verifikasi';
  if (kasus.status === 'DALAM_PENILAIAN' && kasus.assignedEstimatorId === actorId && !record.assessment) return 'penilaian';
  if ((kasus.status === 'DIJADWALKAN' || kasus.status === 'DIKERJAKAN') && record.schedule?.workerIds.includes(actorId)) return 'perbaikan';
  return null;
}

function toTask(record: StaffKasusRecord, kind: TaskKind): StaffTask {
  const { kasus, schedule } = record;
  return {
    kasusId: kasus.id,
    kind,
    damageType: kasus.damageType,
    addressHint: kasus.addressHint,
    lat: kasus.lat,
    lng: kasus.lng,
    status: kasus.status,
    priorityLabel: kasus.priorityLabel,
    scheduledStart: schedule?.start ?? null,
    scheduledEnd: schedule?.end ?? null,
    crewSize: schedule ? (schedule.workerIds.length === 2 ? 2 : 1) : null,
  };
}

function toQueueItem(record: StaffKasusRecord): QueueItem {
  const { kasus } = record;
  return {
    kasusId: kasus.id,
    damageType: kasus.damageType,
    addressHint: kasus.addressHint,
    status: kasus.status,
    priorityLabel: kasus.priorityLabel,
    priorityScore: kasus.priorityScore,
    priorityReason: kasus.priorityReason,
    priorityManual: kasus.priorityLockedManual,
    distinctReporters: kasus.distinctReporters,
    possibleDuplicateOf: kasus.possibleDuplicateOf,
    gpsFlagged: record.gpsFlagged,
    hasAssessment: record.assessment !== null,
  };
}

/** Staf melihat semua bukti, termasuk yang disembunyikan dari publik. */
async function toEvidence(staff: SupabaseStaffRepository, bukti: Bukti[]): Promise<CaseEvidence[]> {
  const media = bukti.filter((b) => b.mediaKind === 'photo' || b.mediaKind === 'video');
  const urls = await staff.signEvidenceUrls(media.map((b) => b.storagePath));
  const counters = new Map<string, number>();
  return media.map((b) => {
    const name = b.mediaKind === 'video' ? 'Video' : STAGE_LABEL[b.stage];
    const n = (counters.get(name) ?? 0) + 1;
    counters.set(name, n);
    return { id: b.id, label: `${name} ${n}`, hidden: b.hiddenByBoss, mediaKind: b.mediaKind, url: urls.get(b.storagePath) ?? null };
  });
}

const byPriority = (a: QueueItem, b: QueueItem) => PRIORITY_ORDER.indexOf(a.priorityLabel) - PRIORITY_ORDER.indexOf(b.priorityLabel) || b.priorityScore - a.priorityScore;
const isKoordinator = (actor: StaffActor) => actor.role === 'koordinator';
const statusText = (from: KasusStatus | null, to: KasusStatus) => (from ? `Mengubah status ${from} ke ${to}` : `Status awal ${to}`);

export function createSupabaseStaffApi(): StaffApi {
  return {
    async listTasks(actor) {
      const records = await deps().staff.listOpenRecords(OPEN_CASES_LIMIT);
      return records
        .flatMap((r) => {
          const kind = taskKindFor(r, actor.id);
          return kind ? [toTask(r, kind)] : [];
        })
        .sort((x, y) => x.priorityLabel.localeCompare(y.priorityLabel));
    },

    async getTask(actor, kasusId, kind) {
      const d = deps();
      const record = await d.staff.getRecord(kasusId);
      if (!record || taskKindFor(record, actor.id) !== kind) return null;
      return { ...toTask(record, kind), evidence: await toEvidence(d.staff, await d.repo.listBuktiByKasusId(kasusId, true)) };
    },

    submitVerification: (actor, input) =>
      run(() => submitVerificationUseCase({ ...input, actor: asRef(actor) }, deps().workflow)),

    submitAssessment: (actor, input) => runVoid(() => submitAssessmentUseCase({ ...input, actor: asRef(actor) }, deps().workflow)),

    startRepair: (actor, kasusId) => runVoid(() => startRepairUseCase({ actor: asRef(actor), kasusId }, deps().workflow)),

    finishRepair: (actor, input) =>
      runVoid(() =>
        finishRepairUseCase(
          { actor: asRef(actor), kasusId: input.kasusId, note: input.note, afterToken: input.afterToken, actualDurationHours: input.actualDurationHours, actualCostRp: input.actualCostRp },
          deps().workflow,
        ),
      ),

    async listQueue(actor) {
      if (!isKoordinator(actor)) return [];
      return (await deps().staff.listOpenRecords(OPEN_CASES_LIMIT)).map(toQueueItem).sort(byPriority);
    },

    async getCoordinatorKasus(actor, kasusId) {
      if (!isKoordinator(actor)) return null;
      const d = deps();
      const record = await d.staff.getRecord(kasusId);
      if (!record) return null;
      const [laporan, bukti, events, corrections, staffList] = await Promise.all([
        d.staff.listLaporan(kasusId),
        d.repo.listBuktiByKasusId(kasusId, true),
        d.staff.listHistory(kasusId),
        d.correctionRepo.listCorrectionsByKasus(kasusId),
        d.staff.listActiveStaff(),
      ]);
      const names = new Map(staffList.map((s) => [s.id, s.displayName]));
      const history: CaseHistoryItem[] = [
        ...events.map((e) =>
          e.kasusId !== kasusId
            ? { at: e.at, by: 'AI', what: `Menggabungkan laporan dari ${e.kasusId} ke kasus ini secara otomatis`, reason: e.note }
            : { at: e.at, by: e.actorRole === 'system' ? 'Sistem' : e.actorName, what: statusText(e.fromStatus, e.toStatus), reason: e.note },
        ),
        ...corrections.map((c) => ({
          at: c.createdAt,
          by: names.get(c.actorId) ?? 'Koordinator',
          what: [CORRECTION_LABEL[c.kind], c.before && c.after ? `${c.before} → ${c.after}` : null].filter(Boolean).join(': '),
          reason: c.reason,
        })),
      ].sort((a, b) => b.at.localeCompare(a.at));

      return {
        ...toQueueItem(record),
        lat: record.kasus.lat,
        lng: record.kasus.lng,
        laporan: laporan.map((l) => ({ id: l.id, reporterName: l.reporterName, phoneMasked: l.reporterPhone ? maskPhoneNumber(l.reporterPhone) : '-', description: l.description, createdAt: l.createdAt })),
        evidence: await toEvidence(d.staff, bukti),
        history,
      };
    },

    async listWorkers(actor) {
      if (!isKoordinator(actor)) return [];
      const d = deps();
      const [staffList, records] = await Promise.all([d.staff.listActiveStaff(), d.staff.listOpenRecords(OPEN_CASES_LIMIT)]);
      return staffList
        .filter((s) => s.role === 'petugas')
        .map((s) => ({ id: s.id, name: s.displayName, activeTasks: records.filter((r) => taskKindFor(r, s.id) !== null).length }));
    },

    assignTask: (actor, input) => runVoid(() => assignTaskUseCase({ ...input, actor: asRef(actor) }, deps().workflow)),

    async listPendingSchedule(actor) {
      if (!isKoordinator(actor)) return [];
      return (await deps().staff.listOpenRecords(OPEN_CASES_LIMIT))
        .filter((r) => r.kasus.status === 'DALAM_PENILAIAN' && r.assessment)
        .map((r) => ({
          kasusId: r.kasus.id,
          damageType: r.kasus.damageType,
          addressHint: r.kasus.addressHint,
          priorityLabel: r.kasus.priorityLabel,
          durationHours: r.assessment!.durationHours,
          crewSize: r.assessment!.crewSize,
        }));
    },

    async listScheduleBlocks(actor, dateKey) {
      if (!isKoordinator(actor) || !isValidDateKey(dateKey)) return [];
      const dayStart = jakartaDate(dateKey, 0);
      const dayEnd = new Date(dayStart.getTime() + 24 * 3600 * 1000);
      const slots = await deps().staff.listScheduledSlots(dayStart.toISOString(), dayEnd.toISOString());
      return slots.filter((s) => jakartaParts(new Date(s.start)).dateKey === dateKey);
    },

    scheduleKasus: (actor, input) => runVoid(() => scheduleKasusUseCase({ ...input, actor: asRef(actor) }, deps().workflow)),

    overridePriority: (actor, input) => runVoid(() => overridePriorityUseCase({ ...input, actor: asUser(actor) }, deps().corrections)),

    changeStatus: (actor, input) => runVoid(() => changeStatusUseCase({ ...input, actor: asRef(actor) }, deps().workflow)),

    splitLaporan: (actor, input) =>
      run(async () => {
        const result = await splitLaporanUseCase({ ...input, actor: asUser(actor) }, deps().corrections);
        return { newKasusId: result.newKasusId };
      }),

    mergeDuplicate: (actor, input) =>
      run(async () => {
        const result = await confirmDuplicateMergeUseCase({ ...input, actor: asUser(actor) }, deps().corrections);
        return { targetKasusId: result.targetKasusId };
      }),

    dismissDuplicate: (actor, input) => runVoid(() => dismissDuplicateUseCase({ ...input, actor: asUser(actor) }, deps().corrections)),

    setEvidenceHidden: (actor, input) => runVoid(() => setEvidenceHiddenUseCase({ ...input, actor: asRef(actor) }, deps().workflow)),
  };
}
