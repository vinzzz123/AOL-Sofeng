import { evaluateWorkerArrivalDistance } from '@/domain/geo';
import { canOverrideStatus, isActiveStatus, canTransition } from '@/domain/status';
import type { KasusStatus, PriorityLabel, PublicKasusSummary } from '@/domain/types';
import { DEV_KASUS } from '@/lib/dev-fixtures';
import { WORKERS, jakartaParts, validateSlot, type Slot } from '@/lib/staff/schedule';
import type { ActionResult, AssessmentInput, CaseEvidence, CaseHistoryItem, CaseLaporan, FinishInput, PendingSchedule, QueueItem, ScheduleBlock, StaffActor, StaffApi, StaffTask, TaskKind, VerificationInput, WorkerInfo } from '@/lib/staff/types';

export const DEV_PETUGAS_ID = 'dev-petugas-1';

interface Assignment {
  kind: TaskKind;
  workerIds: string[];
  done: boolean;
}
interface CaseRecord {
  summary: PublicKasusSummary;
  assignments: Assignment[];
  schedule: { start: string; end: string; crewSize: 1 | 2 } | null;
  flagged: boolean;
  assessment: { durationHours: number; crewSize: 1 | 2; costRp: number; materials: string } | null;
  priorityManual: boolean;
  possibleDuplicateOf: string | null;
  laporan: CaseLaporan[];
  evidence: CaseEvidence[];
  history: CaseHistoryItem[];
}
export interface StoreState {
  records: Map<string, CaseRecord>;
}

const day = 24 * 3600 * 1000;

/** Data awal contoh: sebagian tugas milik petugas dev, sisanya milik petugas lain. */
export function seedStore(now: Date = new Date()): StoreState {
  const records = new Map<string, CaseRecord>();
  for (const summary of DEV_KASUS) {
    const names = ['Warga', 'Budi Santoso', 'Warga', 'Siti Aminah'];
    records.set(summary.id, {
      summary: { ...summary },
      assignments: [],
      schedule: null,
      flagged: false,
      assessment: null,
      priorityManual: false,
      possibleDuplicateOf: summary.id === 'KS-0021' ? 'KS-0012' : null,
      laporan: Array.from({ length: summary.distinctReporters }, (_, i) => ({ id: `LP-${summary.id.slice(3)}${i}`, reporterName: names[i % names.length] ?? 'Warga', phoneMasked: `08${i}2 •••• ${7890 + i}`, description: i === 0 ? (summary.priorityReason ?? 'Kerusakan dilaporkan warga.') : 'Kondisi makin memburuk.', createdAt: summary.createdAt })),
      evidence: [{ id: `${summary.id}-f1`, label: 'foto1.jpg', hidden: false, mediaKind: 'photo', url: null }, { id: `${summary.id}-f2`, label: 'foto2.jpg', hidden: false, mediaKind: 'photo', url: null }],
      history: [],
    });
  }
  const assign = (id: string, kind: TaskKind, workers: string[]) => records.get(id)?.assignments.push({ kind, workerIds: workers, done: false });
  const book = (id: string, startOffsetDays: number, hours: number, crewSize: 1 | 2) => {
    const r = records.get(id);
    if (!r) return;
    const start = new Date(now.getTime() + startOffsetDays * day);
    start.setHours(8, 0, 0, 0);
    r.schedule = { start: start.toISOString(), end: new Date(start.getTime() + hours * 3600 * 1000).toISOString(), crewSize };
  };
  assign('KS-0023', 'verifikasi', [DEV_PETUGAS_ID]);
  assign('KS-0008', 'penilaian', [DEV_PETUGAS_ID]);
  assign('KS-0012', 'perbaikan', [DEV_PETUGAS_ID, 'dev-petugas-2']);
  assign('KS-0017', 'perbaikan', [DEV_PETUGAS_ID]);
  book('KS-0012', 1, 6, 2);
  const dup = records.get('KS-0023');
  if (dup) dup.possibleDuplicateOf = 'KS-0017';
  const ready = records.get('KS-0014');
  if (ready) {
    ready.summary.status = 'DALAM_PENILAIAN';
    ready.assessment = { durationHours: 6, crewSize: 2, costRp: 1_500_000, materials: 'Aspal dingin 8 sak, alat pemadat' };
  }
  book('KS-0017', 0, 4, 1);
  return { records };
}

const holder = globalThis as unknown as { __laporrwStaffStore?: StoreState };
const store = (): StoreState => (holder.__laporrwStaffStore ??= seedStore());
export const resetStaffStore = (state: StoreState = seedStore()) => {
  holder.__laporrwStaffStore = state;
};

const KIND_STATUSES: Record<TaskKind, KasusStatus[]> = {
  verifikasi: ['MENUNGGU_VERIFIKASI'],
  penilaian: ['DALAM_PENILAIAN'],
  perbaikan: ['DIJADWALKAN', 'DIKERJAKAN'],
};

function toTask(r: CaseRecord, kind: TaskKind): StaffTask {
  const s = r.summary;
  return {
    kasusId: s.id,
    kind,
    damageType: s.damageType,
    addressHint: s.addressHint,
    lat: s.lat,
    lng: s.lng,
    status: s.status,
    priorityLabel: s.priorityLabel,
    scheduledStart: r.schedule?.start ?? null,
    scheduledEnd: r.schedule?.end ?? null,
    crewSize: r.schedule?.crewSize ?? null,
  };
}

function findAssigned(actor: StaffActor, kasusId: string, kind: TaskKind): { record: CaseRecord; assignment: Assignment } | null {
  const record = store().records.get(kasusId);
  const assignment = record?.assignments.find((a) => a.kind === kind && !a.done && a.workerIds.includes(actor.id));
  return record && assignment && KIND_STATUSES[kind].includes(record.summary.status) ? { record, assignment } : null;
}

function move(record: CaseRecord, to: KasusStatus, actor: StaffActor, reason?: string | null): ActionResult {
  const check = canTransition(record.summary.status, to, actor.role, reason);
  if (!check.allowed) return { ok: false, error: check.error ?? 'Perubahan status tidak diizinkan' };
  record.summary.status = to;
  record.summary.updatedAt = new Date().toISOString();
  return { ok: true, data: undefined };
}

const notYours: ActionResult = { ok: false, error: 'Tugas ini tidak ditemukan atau bukan tugas Anda' };


const PRIORITY_ORDER: PriorityLabel[] = ['P1', 'P2', 'P3', 'P4'];
const nowIso = () => new Date().toISOString();
const isCoordinator = (a: StaffActor) => a.role === 'koordinator';
const forbidden: ActionResult<never> = { ok: false, error: 'Hanya koordinator yang dapat melakukan tindakan ini' };
const needReason = (reason: string): { ok: false; error: string } | null => (reason.trim().length < 3 ? { ok: false, error: 'Alasan wajib diisi' } : null);

function log(r: CaseRecord, actor: StaffActor, what: string, reason: string | null = null) {
  r.history.unshift({ at: nowIso(), by: actor.displayName, what, reason: reason?.trim() || null });
}

function asQueue(r: CaseRecord): QueueItem {
  const s = r.summary;
  return {
    kasusId: s.id,
    damageType: s.damageType,
    addressHint: s.addressHint,
    status: s.status,
    priorityLabel: s.priorityLabel,
    priorityScore: s.priorityScore,
    priorityReason: s.priorityReason,
    priorityManual: r.priorityManual,
    distinctReporters: s.distinctReporters,
    possibleDuplicateOf: r.possibleDuplicateOf,
    gpsFlagged: r.flagged,
    hasAssessment: r.assessment !== null,
  };
}

function allSlots(): Slot[] {
  const out: Slot[] = [];
  for (const r of store().records.values()) {
    const crew = r.assignments.find((a) => a.kind === 'perbaikan');
    if (!r.schedule || !crew) continue;
    for (const workerId of crew.workerIds) out.push({ kasusId: r.summary.id, workerId, start: new Date(r.schedule.start), end: new Date(r.schedule.end) });
  }
  return out;
}

const validWorkers = (ids: string[]) => ids.length > 0 && ids.every((id) => WORKERS.some((w) => w.id === id));

export const mockStaffApi: StaffApi = {
  async listTasks(actor) {
    const tasks: StaffTask[] = [];
    for (const record of store().records.values()) {
      for (const a of record.assignments) {
        if (!a.done && a.workerIds.includes(actor.id) && KIND_STATUSES[a.kind].includes(record.summary.status)) tasks.push(toTask(record, a.kind));
      }
    }
    return tasks.sort((x, y) => x.priorityLabel.localeCompare(y.priorityLabel));
  },

  async getTask(actor, kasusId, kind) {
    const found = findAssigned(actor, kasusId, kind);
    return found ? toTask(found.record, kind) : null;
  },

  async submitVerification(actor, input: VerificationInput) {
    const found = findAssigned(actor, input.kasusId, 'verifikasi');
    if (!found) return notYours;
    const { record, assignment } = found;

    let distanceMeters: number | null = null;
    let flagged = false;
    if (input.isValid) {
      if (!input.arrivalToken) return { ok: false, error: 'Foto kedatangan wajib diambil' };
      if (!input.severity || !input.estimatedDurationHours) return { ok: false, error: 'Tingkat keparahan dan perkiraan durasi wajib diisi' };
      if (input.workerLat != null && input.workerLng != null) {
        const check = evaluateWorkerArrivalDistance(record.summary.lat, record.summary.lng, input.workerLat, input.workerLng);
        distanceMeters = check.distanceMeters;
        flagged = check.needsWarningFlag;
      }
    }
    const moved = move(record, input.isValid ? 'TERVERIFIKASI' : 'DITOLAK', actor, input.rejectedReason);
    if (!moved.ok) return moved;
    if (input.isValid) record.summary.severity = input.severity ?? null;
    else record.summary.rejectedReason = input.rejectedReason?.trim() ?? null;
    record.flagged = flagged;
    assignment.done = true;
    return { ok: true, data: { distanceMeters, flagged } };
  },

  async submitAssessment(actor, input: AssessmentInput) {
    const found = findAssigned(actor, input.kasusId, 'penilaian');
    if (!found) return notYours;
    if (!input.materialsNeeded.trim()) return { ok: false, error: 'Bahan dan alat wajib diisi' };
    found.assignment.done = true;
    found.record.assessment = { durationHours: input.estimatedDurationHours, crewSize: input.crewSizeNeeded, costRp: input.estimatedCostRp, materials: input.materialsNeeded.trim() };
    // Status tetap DALAM_PENILAIAN; koordinator yang menjadwalkan (DALAM_PENILAIAN -> DIJADWALKAN).
    return { ok: true, data: undefined };
  },

  async startRepair(actor, kasusId) {
    const found = findAssigned(actor, kasusId, 'perbaikan');
    if (!found) return notYours;
    if (found.record.summary.status !== 'DIJADWALKAN') return { ok: false, error: 'Perbaikan sudah dimulai atau belum dijadwalkan' };
    return move(found.record, 'DIKERJAKAN', actor);
  },

  async finishRepair(actor, input: FinishInput) {
    const found = findAssigned(actor, input.kasusId, 'perbaikan');
    if (!found) return notYours;
    if (!input.afterToken) return { ok: false, error: 'Foto sesudah perbaikan wajib diambil' };
    if (!input.note.trim()) return { ok: false, error: 'Catatan singkat wajib diisi' };
    const moved = move(found.record, 'SELESAI', actor);
    if (moved.ok) found.assignment.done = true;
    return moved;
  },

  async listQueue(actor) {
    if (!isCoordinator(actor)) return [];
    return [...store().records.values()]
      .filter((r) => r.summary.status !== 'SELESAI' && r.summary.status !== 'DITOLAK')
      .map(asQueue)
      .sort((a, b) => PRIORITY_ORDER.indexOf(a.priorityLabel) - PRIORITY_ORDER.indexOf(b.priorityLabel) || b.priorityScore - a.priorityScore);
  },

  async getCoordinatorKasus(actor, kasusId) {
    const r = store().records.get(kasusId);
    if (!r || !isCoordinator(actor)) return null;
    return { ...asQueue(r), lat: r.summary.lat, lng: r.summary.lng, laporan: r.laporan, evidence: r.evidence, history: r.history };
  },

  async listWorkers(actor): Promise<WorkerInfo[]> {
    if (!isCoordinator(actor)) return [];
    return WORKERS.map((w) => ({
      id: w.id,
      name: w.name,
      activeTasks: [...store().records.values()].reduce((n, r) => n + r.assignments.filter((a) => !a.done && a.workerIds.includes(w.id) && KIND_STATUSES[a.kind].includes(r.summary.status)).length, 0),
    }));
  },

  async assignTask(actor, input) {
    if (!isCoordinator(actor)) return forbidden;
    const r = store().records.get(input.kasusId);
    if (!r) return { ok: false, error: 'Kasus tidak ditemukan' };
    if (!validWorkers(input.workerIds) || new Set(input.workerIds).size !== input.workerIds.length) return { ok: false, error: 'Pilih petugas yang valid' };
    const from = r.summary.status;
    const kind: TaskKind | null = from === 'DILAPORKAN' ? 'verifikasi' : from === 'TERVERIFIKASI' ? 'penilaian' : null;
    if (!kind) return { ok: false, error: 'Kasus ini tidak sedang menunggu penugasan' };
    const moved = move(r, kind === 'verifikasi' ? 'MENUNGGU_VERIFIKASI' : 'DALAM_PENILAIAN', actor);
    if (!moved.ok) return moved;
    r.assignments.push({ kind, workerIds: input.workerIds, done: false });
    log(r, actor, `Menugaskan ${input.workerIds.length} petugas untuk ${kind}`, input.note ?? null);
    return { ok: true, data: undefined };
  },

  async listPendingSchedule(actor): Promise<PendingSchedule[]> {
    if (!isCoordinator(actor)) return [];
    return [...store().records.values()]
      .filter((r) => r.summary.status === 'DALAM_PENILAIAN' && r.assessment)
      .map((r) => ({ kasusId: r.summary.id, damageType: r.summary.damageType, addressHint: r.summary.addressHint, priorityLabel: r.summary.priorityLabel, durationHours: r.assessment?.durationHours ?? 0, crewSize: r.assessment?.crewSize ?? 1 }));
  },

  async listScheduleBlocks(actor, dateKey): Promise<ScheduleBlock[]> {
    if (!isCoordinator(actor)) return [];
    return allSlots()
      .filter((sl) => jakartaParts(sl.start).dateKey === dateKey)
      .map((sl) => ({ kasusId: sl.kasusId, workerId: sl.workerId, start: sl.start.toISOString(), end: sl.end.toISOString() }));
  },

  async scheduleKasus(actor, input) {
    if (!isCoordinator(actor)) return forbidden;
    const r = store().records.get(input.kasusId);
    if (!r || r.summary.status !== 'DALAM_PENILAIAN' || !r.assessment) return { ok: false, error: 'Kasus belum selesai dinilai' };
    if (!validWorkers(input.workerIds)) return { ok: false, error: 'Pilih petugas yang valid' };
    const start = new Date(input.startIso);
    if (Number.isNaN(start.getTime())) return { ok: false, error: 'Waktu mulai tidak valid' };
    const check = validateSlot({ start, durationHours: r.assessment.durationHours, crewSize: r.assessment.crewSize, workerIds: input.workerIds, existing: allSlots(), ignoreKasusId: r.summary.id });
    if (!check.ok) return check;
    const moved = move(r, 'DIJADWALKAN', actor);
    if (!moved.ok) return moved;
    r.schedule = { start: start.toISOString(), end: check.end.toISOString(), crewSize: r.assessment.crewSize };
    r.assignments = r.assignments.filter((a) => a.kind !== 'perbaikan');
    r.assignments.push({ kind: 'perbaikan', workerIds: input.workerIds, done: false });
    log(r, actor, 'Menjadwalkan perbaikan');
    return { ok: true, data: undefined };
  },

  async overridePriority(actor, input) {
    if (!isCoordinator(actor)) return forbidden;
    const r = store().records.get(input.kasusId);
    if (!r) return { ok: false, error: 'Kasus tidak ditemukan' };
    const bad = needReason(input.reason);
    if (bad) return bad;
    const before = r.summary.priorityLabel;
    r.summary.priorityLabel = input.label;
    r.priorityManual = true; // prioritas manual tidak ditimpa AI (FR-65)
    log(r, actor, `Mengubah prioritas ${before} ke ${input.label}`, input.reason);
    return { ok: true, data: undefined };
  },

  async changeStatus(actor, input) {
    if (!isCoordinator(actor)) return forbidden;
    const r = store().records.get(input.kasusId);
    if (!r) return { ok: false, error: 'Kasus tidak ditemukan' };
    const check = canOverrideStatus(r.summary.status, input.to, actor.role, input.reason);
    if (!check.allowed) return { ok: false, error: check.error ?? 'Perubahan status tidak diizinkan' };
    const before = r.summary.status;
    r.summary.status = input.to;
    if (input.to === 'DITOLAK') r.summary.rejectedReason = input.reason.trim();
    r.summary.updatedAt = nowIso();
    log(r, actor, `Mengubah status ${before} ke ${input.to}`, input.reason);
    return { ok: true, data: undefined };
  },

  async splitLaporan(actor, input) {
    if (!isCoordinator(actor)) return forbidden;
    const r = store().records.get(input.kasusId);
    if (!r) return { ok: false, error: 'Kasus tidak ditemukan' };
    const bad = needReason(input.reason);
    if (bad) return bad;
    const lap = r.laporan.find((l) => l.id === input.laporanId);
    if (!lap) return { ok: false, error: 'Laporan tidak ditemukan' };
    if (r.laporan.length < 2) return { ok: false, error: 'Kasus hanya punya satu laporan' };
    const maxId = Math.max(...[...store().records.keys()].map((k) => Number(k.slice(3))));
    const newId = `KS-${String(maxId + 1).padStart(4, '0')}`;
    r.laporan = r.laporan.filter((l) => l.id !== lap.id);
    r.summary.distinctReporters = r.laporan.length;
    store().records.set(newId, { ...r, summary: { ...r.summary, id: newId, status: 'DILAPORKAN', distinctReporters: 1, createdAt: lap.createdAt }, assignments: [], schedule: null, assessment: null, flagged: false, possibleDuplicateOf: null, laporan: [lap], evidence: [], history: [] });
    log(r, actor, `Memisahkan ${lap.id} menjadi ${newId}`, input.reason);
    return { ok: true, data: { newKasusId: newId } };
  },

  async mergeDuplicate(actor, input) {
    if (!isCoordinator(actor)) return forbidden;
    const r = store().records.get(input.kasusId);
    if (!r) return { ok: false, error: 'Kasus tidak ditemukan' };
    const bad = needReason(input.reason);
    if (bad) return bad;
    const target = r.possibleDuplicateOf ? store().records.get(r.possibleDuplicateOf) : undefined;
    if (!target) return { ok: false, error: 'Pilih kasus tujuan penggabungan' };
    if (!isActiveStatus(r.summary.status) || !isActiveStatus(target.summary.status)) return { ok: false, error: 'Kasus yang sudah selesai atau ditolak tidak bisa digabung' };
    target.laporan = [...target.laporan, ...r.laporan];
    target.evidence = [...target.evidence, ...r.evidence];
    target.summary.distinctReporters += r.laporan.length;
    log(target, actor, `Menggabungkan ${input.kasusId} ke kasus ini`, input.reason);
    r.laporan = [];
    r.evidence = [];
    r.summary.status = 'DITOLAK';
    log(r, actor, `Menggabungkan kasus ke ${target.summary.id}`, input.reason);
    return { ok: true, data: { targetKasusId: target.summary.id } };
  },

  async dismissDuplicate(actor, input) {
    if (!isCoordinator(actor)) return forbidden;
    const r = store().records.get(input.kasusId);
    if (!r) return { ok: false, error: 'Kasus tidak ditemukan' };
    const bad = needReason(input.reason);
    if (bad) return bad;
    if (!r.possibleDuplicateOf) return { ok: false, error: 'Kasus ini tidak ditandai kemungkinan duplikat' };
    r.possibleDuplicateOf = null;
    log(r, actor, 'Menandai bukan duplikat', input.reason);
    return { ok: true, data: undefined };
  },

  async setEvidenceHidden(actor, input) {
    if (!isCoordinator(actor)) return forbidden;
    const r = store().records.get(input.kasusId);
    const ev = r?.evidence.find((e) => e.id === input.evidenceId);
    if (!r || !ev) return { ok: false, error: 'Foto tidak ditemukan' };
    ev.hidden = input.hidden;
    log(r, actor, `${input.hidden ? 'Menyembunyikan' : 'Menampilkan'} ${ev.label} untuk publik`);
    return { ok: true, data: undefined };
  },
};
