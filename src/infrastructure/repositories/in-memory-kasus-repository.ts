import { randomUUID } from 'node:crypto';
import { ACTIVE_STATUSES } from '@/domain/status';
import { haversineMeters } from '@/domain/geo';
import type {
  ActiveKasusCandidate,
  AiCorrection,
  AiRun,
  Bukti,
  DamageType,
  Jadwal,
  Kasus,
  KasusStatus,
  Laporan,
  MyLaporanItem,
  Penilaian,
  PriorityLabel,
  PrioritySource,
  PublicKasusDetail,
  PublicKasusSummary,
  StaffRole,
  StatusEvent,
  User,
  Verifikasi,
} from '@/domain/types';
import type {
  AiCorrectionRepository,
  AiRunRepository,
  CreateBuktiInput,
  CreateKasusInput,
  CreateLaporanInput,
  CreateStatusEventInput,
  KasusRepository,
  LinkLaporanMeta,
  ListPublicKasusFilter,
  LogAiCorrectionInput,
  LogAiRunInput,
  PaginatedResult,
  SetPriorityOptions,
  SetPriorityResult,
} from './contracts';
import { PhoneInUseError } from './contracts';

function formatSeqId(prefix: 'KS' | 'LP', seq: number): string {
  return seq < 10000 ? `${prefix}-${String(seq).padStart(4, '0')}` : `${prefix}-${seq}`;
}

export class InMemoryKasusRepository implements KasusRepository, AiRunRepository, AiCorrectionRepository {
  private kasusSeq = 0;
  private laporanSeq = 0;
  private readonly users = new Map<string, User>();
  private readonly kasusMap = new Map<string, Kasus>();
  private readonly laporanMap = new Map<string, Laporan>();
  private readonly buktiList: Bukti[] = [];
  private readonly statusEvents: StatusEvent[] = [];
  private readonly verifikasiMap = new Map<string, Verifikasi>();
  private readonly penilaianMap = new Map<string, Penilaian>();
  private readonly jadwalMap = new Map<string, Jadwal>();
  private readonly aiRuns: AiRun[] = [];
  private readonly corrections: AiCorrection[] = [];

  seedUser(user: User): void {
    this.users.set(user.id, { ...user });
  }

  seedVerifikasi(v: Verifikasi): void {
    this.verifikasiMap.set(v.kasusId, { ...v });
  }

  seedPenilaian(p: Penilaian): void {
    this.penilaianMap.set(p.kasusId, { ...p });
  }

  seedJadwal(j: Jadwal): void {
    this.jadwalMap.set(j.kasusId, { ...j });
  }

  hideBuktiForTest(buktiId: string, reason: string): void {
    const item = this.buktiList.find((b) => b.id === buktiId);
    if (item) {
      item.hiddenByBoss = true;
      item.hiddenReason = reason;
    }
  }

  async createKasus(input: CreateKasusInput): Promise<Kasus> {
    this.kasusSeq += 1;
    const now = new Date().toISOString();
    const record: Kasus = {
      id: formatSeqId('KS', this.kasusSeq),
      damageType: input.damageType,
      lat: input.lat,
      lng: input.lng,
      addressHint: input.addressHint ?? null,
      status: 'DILAPORKAN',
      priorityScore: input.priorityScore ?? 0,
      priorityLabel: input.priorityLabel ?? 'P4',
      priorityReason: input.priorityReason ?? 'Menunggu analisis prioritas',
      prioritySource: input.prioritySource ?? 'baseline',
      priorityLockedManual: false,
      severity: null,
      distinctReporters: 1,
      possibleDuplicateOf: input.possibleDuplicateOf ?? null,
      duplicateFlag: input.duplicateFlag ?? 'none',
      assignedVerifierId: null,
      assignedEstimatorId: null,
      rejectedReason: null,
      createdAt: now,
      updatedAt: now,
    };
    this.kasusMap.set(record.id, record);
    return { ...record };
  }

  async createLaporan(input: CreateLaporanInput): Promise<Laporan> {
    if (!this.kasusMap.has(input.kasusId)) {
      throw new Error(`Kasus ${input.kasusId} tidak ditemukan`);
    }
    this.laporanSeq += 1;
    const record: Laporan = {
      id: formatSeqId('LP', this.laporanSeq),
      kasusId: input.kasusId,
      reporterId: input.reporterId,
      damageType: input.damageType,
      description: input.description,
      lat: input.lat,
      lng: input.lng,
      aiSimilarityScore: input.aiSimilarityScore ?? null,
      aiSimilarityReason: input.aiSimilarityReason ?? null,
      mergedFromKasusId: input.mergedFromKasusId ?? null,
      createdAt: new Date().toISOString(),
    };
    this.laporanMap.set(record.id, record);
    this.recountReportersSync(input.kasusId);
    return { ...record };
  }

  async addBukti(input: CreateBuktiInput): Promise<Bukti> {
    if (this.buktiList.some((b) => b.storagePath === input.storagePath)) {
      throw new Error(`Bukti dengan path ${input.storagePath} sudah digunakan`);
    }
    const record: Bukti = {
      id: randomUUID(),
      kasusId: input.kasusId,
      laporanId: input.laporanId ?? null,
      stage: input.stage,
      mediaKind: input.mediaKind,
      mimeType: input.mimeType,
      storagePath: input.storagePath,
      sizeBytes: input.sizeBytes,
      durationSeconds: input.durationSeconds ?? null,
      exifStripped: input.exifStripped,
      hiddenByBoss: false,
      hiddenReason: null,
      uploadedBy: input.uploadedBy,
      createdAt: new Date().toISOString(),
    };
    this.buktiList.push(record);
    return { ...record };
  }

  async findUsedStoragePaths(storagePaths: readonly string[]): Promise<string[]> {
    const wanted = new Set(storagePaths);
    return this.buktiList
      .filter((b) => wanted.has(b.storagePath))
      .map((b) => b.storagePath);
  }

  async rollbackReportCreation(ids: { kasusId: string; laporanId?: string }): Promise<void> {
    for (let i = this.buktiList.length - 1; i >= 0; i -= 1) {
      const b = this.buktiList[i];
      if (b && (b.kasusId === ids.kasusId || (ids.laporanId && b.laporanId === ids.laporanId))) {
        this.buktiList.splice(i, 1);
      }
    }
    for (let i = this.statusEvents.length - 1; i >= 0; i -= 1) {
      if (this.statusEvents[i]?.kasusId === ids.kasusId) {
        this.statusEvents.splice(i, 1);
      }
    }
    if (ids.laporanId) {
      this.laporanMap.delete(ids.laporanId);
    }
    this.kasusMap.delete(ids.kasusId);
  }

  async addStatusEvent(input: CreateStatusEventInput): Promise<StatusEvent> {
    const record: StatusEvent = {
      id: randomUUID(),
      kasusId: input.kasusId,
      fromStatus: input.fromStatus,
      toStatus: input.toStatus,
      actorId: input.actorId,
      actorRole: input.actorRole,
      note: input.note ?? null,
      createdAt: new Date().toISOString(),
    };
    this.statusEvents.push(record);
    return { ...record };
  }

  async findActiveKasusNear(
    lat: number,
    lng: number,
    radiusM: number,
    damageTypes?: readonly DamageType[],
    limit = 5,
  ): Promise<ActiveKasusCandidate[]> {
    const activeSet = new Set<KasusStatus>(ACTIVE_STATUSES);
    const matches: ActiveKasusCandidate[] = [];

    for (const kasus of this.kasusMap.values()) {
      if (!activeSet.has(kasus.status)) {
        continue;
      }
      if (damageTypes && damageTypes.length > 0 && !damageTypes.includes(kasus.damageType)) {
        continue;
      }
      const distanceMeters = haversineMeters(lat, lng, kasus.lat, kasus.lng);
      if (distanceMeters <= radiusM) {
        matches.push({
          kasusId: kasus.id,
          damageType: kasus.damageType,
          lat: kasus.lat,
          lng: kasus.lng,
          status: kasus.status,
          priorityScore: kasus.priorityScore,
          priorityLabel: kasus.priorityLabel,
          distinctReporters: kasus.distinctReporters,
          distanceMeters,
          createdAt: kasus.createdAt,
        });
      }
    }

    matches.sort((a, b) => {
      if (a.distanceMeters !== b.distanceMeters) {
        return a.distanceMeters - b.distanceMeters;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });

    return matches.slice(0, limit);
  }

  private recountReportersSync(kasusId: string): number {
    const kasus = this.kasusMap.get(kasusId);
    if (!kasus) {
      return 0;
    }
    const distinct = new Set<string>();
    for (const laporan of this.laporanMap.values()) {
      if (laporan.kasusId === kasusId) {
        distinct.add(laporan.reporterId);
      }
    }
    kasus.distinctReporters = distinct.size;
    kasus.updatedAt = new Date().toISOString();
    return distinct.size;
  }

  async linkLaporan(
    laporanId: string,
    targetKasusId: string,
    meta?: LinkLaporanMeta,
  ): Promise<string> {
    const laporan = this.laporanMap.get(laporanId);
    if (!laporan) {
      throw new Error(`Laporan ${laporanId} tidak ditemukan`);
    }
    const target = this.kasusMap.get(targetKasusId);
    if (!target) {
      throw new Error(`Kasus target ${targetKasusId} tidak ditemukan`);
    }
    if (target.status === 'SELESAI' || target.status === 'DITOLAK') {
      throw new Error(`Kasus target ${targetKasusId} sudah ditutup (${target.status})`);
    }

    const oldKasusId = laporan.kasusId;
    if (oldKasusId === targetKasusId) {
      this.recountReportersSync(targetKasusId);
      return targetKasusId;
    }

    laporan.mergedFromKasusId = oldKasusId;
    laporan.kasusId = targetKasusId;
    if (meta?.similarityScore !== undefined) {
      laporan.aiSimilarityScore = meta.similarityScore;
    }
    if (meta?.reason !== undefined) {
      laporan.aiSimilarityReason = meta.reason;
    }

    for (const bukti of this.buktiList) {
      if (bukti.laporanId === laporanId) {
        bukti.kasusId = targetKasusId;
      }
    }

    this.recountReportersSync(targetKasusId);
    const remaining = this.recountReportersSync(oldKasusId);

    const oldKasus = this.kasusMap.get(oldKasusId);
    const oldStatus = oldKasus?.status;
    if (oldKasus && remaining === 0 && oldStatus && oldStatus !== 'SELESAI' && oldStatus !== 'DITOLAK') {
      oldKasus.status = 'DITOLAK';
      oldKasus.duplicateFlag = 'merged';
      oldKasus.possibleDuplicateOf = targetKasusId;
      oldKasus.rejectedReason = `Digabung ke ${targetKasusId}`;
      oldKasus.updatedAt = new Date().toISOString();
      await this.addStatusEvent({
        kasusId: oldKasusId,
        fromStatus: oldStatus,
        toStatus: 'DITOLAK',
        actorId: meta?.actorId ?? laporan.reporterId,
        actorRole: meta?.actorId ? 'koordinator' : 'system',
        note: meta?.reason ?? `Digabung otomatis ke kasus ${targetKasusId}`,
      });
    }

    return targetKasusId;
  }

  async unlinkLaporan(
    laporanId: string,
    actorId: string,
    reason: string,
  ): Promise<string> {
    if (!reason || reason.trim().length === 0) {
      throw new Error('Alasan pemisahan laporan wajib diisi');
    }

    const actor = this.users.get(actorId);
    if (!actor || !actor.isActive || actor.role !== 'koordinator') {
      throw new Error('Hanya koordinator yang dapat memisahkan laporan');
    }

    const laporan = this.laporanMap.get(laporanId);
    if (!laporan) {
      throw new Error(`Laporan ${laporanId} tidak ditemukan`);
    }

    const oldKasusId = laporan.kasusId;
    const oldLaporanCount = Array.from(this.laporanMap.values()).filter(
      (item) => item.kasusId === oldKasusId,
    ).length;
    if (oldLaporanCount <= 1) {
      throw new Error(
        `Laporan ${laporanId} adalah satu-satunya laporan pada kasus ${oldKasusId} sehingga tidak dapat dipisahkan`,
      );
    }

    const newKasus = await this.createKasus({
      damageType: laporan.damageType,
      lat: laporan.lat,
      lng: laporan.lng,
      priorityScore: 0,
      priorityLabel: 'P4',
      priorityReason: `Dipisah manual dari kasus ${oldKasusId}`,
      prioritySource: 'baseline',
    });

    laporan.kasusId = newKasus.id;
    laporan.mergedFromKasusId = null;
    laporan.aiSimilarityScore = null;
    laporan.aiSimilarityReason = `Dipisah manual: ${reason.trim()}`;

    for (const bukti of this.buktiList) {
      if (bukti.laporanId === laporanId) {
        bukti.kasusId = newKasus.id;
      }
    }

    this.recountReportersSync(oldKasusId);
    this.recountReportersSync(newKasus.id);

    await this.addStatusEvent({
      kasusId: newKasus.id,
      fromStatus: null,
      toStatus: 'DILAPORKAN',
      actorId,
      actorRole: 'koordinator',
      note: `Dipisah dari ${oldKasusId}: ${reason.trim()}`,
    });

    return newKasus.id;
  }

  async setPriority(
    kasusId: string,
    score: number,
    label: PriorityLabel,
    reason: string,
    source: PrioritySource,
    options?: SetPriorityOptions,
  ): Promise<SetPriorityResult> {
    if (score < 0 || score > 100) {
      throw new Error('Skor prioritas harus antara 0 dan 100');
    }
    const kasus = this.kasusMap.get(kasusId);
    if (!kasus) {
      throw new Error(`Kasus ${kasusId} tidak ditemukan`);
    }

    const forceManual = options?.forceManual ?? false;
    if (kasus.priorityLockedManual && source !== 'manual' && !forceManual) {
      return { updated: false, skipReason: 'locked_by_manual_override' };
    }

    kasus.priorityScore = Math.round(score);
    kasus.priorityLabel = label;
    kasus.priorityReason = (reason.trim() || 'Skor diperbarui').slice(0, 200);
    kasus.prioritySource = source;
    if (source === 'manual') {
      kasus.priorityLockedManual = true;
    } else if (forceManual) {
      kasus.priorityLockedManual = false;
    }
    kasus.updatedAt = new Date().toISOString();

    return { updated: true };
  }

  async markPossibleDuplicate(kasusId: string, targetKasusId: string): Promise<void> {
    const kasus = this.kasusMap.get(kasusId);
    if (!kasus) {
      return;
    }
    kasus.possibleDuplicateOf = targetKasusId;
    kasus.duplicateFlag = 'possible_duplicate';
    kasus.updatedAt = new Date().toISOString();
  }

  async getKasusById(kasusId: string): Promise<Kasus | null> {
    const found = this.kasusMap.get(kasusId);
    return found ? { ...found } : null;
  }

  async getLaporanById(laporanId: string): Promise<Laporan | null> {
    const found = this.laporanMap.get(laporanId);
    return found ? { ...found } : null;
  }

  async listLaporanByKasusId(kasusId: string): Promise<Laporan[]> {
    return Array.from(this.laporanMap.values())
      .filter((item) => item.kasusId === kasusId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((item) => ({ ...item }));
  }

  async listBuktiByKasusId(kasusId: string, includeHidden = false): Promise<Bukti[]> {
    return this.buktiList
      .filter((item) => item.kasusId === kasusId && (includeHidden || !item.hiddenByBoss))
      .map((item) => ({ ...item }));
  }

  async listPublicKasus(
    filter: ListPublicKasusFilter = {},
  ): Promise<PaginatedResult<PublicKasusSummary>> {
    const page = Math.max(1, filter.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, filter.pageSize ?? 20));
    const activeSet = new Set<KasusStatus>(ACTIVE_STATUSES);

    const filtered = Array.from(this.kasusMap.values())
      .filter((k) => k.duplicateFlag !== 'merged')
      .filter((k) => {
        if (!filter.status) return true;
        if (filter.status === 'active') return activeSet.has(k.status);
        return k.status === filter.status;
      })
      .filter((k) => (filter.damageType ? k.damageType === filter.damageType : true))
      .filter((k) => (filter.priority ? k.priorityLabel === filter.priority : true))
      .sort((a, b) => {
        if (b.priorityScore !== a.priorityScore) {
          return b.priorityScore - a.priorityScore;
        }
        return b.createdAt.localeCompare(a.createdAt);
      });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const start = (page - 1) * pageSize;
    const items: PublicKasusSummary[] = filtered.slice(start, start + pageSize).map((k) => ({
      id: k.id,
      damageType: k.damageType,
      lat: k.lat,
      lng: k.lng,
      addressHint: k.addressHint,
      status: k.status,
      priorityScore: k.priorityScore,
      priorityLabel: k.priorityLabel,
      priorityReason: k.priorityReason,
      severity: k.severity,
      distinctReporters: k.distinctReporters,
      rejectedReason: k.rejectedReason,
      createdAt: k.createdAt,
      updatedAt: k.updatedAt,
    }));

    return { items, total, page, pageSize, totalPages };
  }

  async getPublicKasusDetail(kasusId: string): Promise<PublicKasusDetail | null> {
    const k = this.kasusMap.get(kasusId);
    if (!k || k.duplicateFlag === 'merged') {
      return null;
    }

    const reports = (await this.listLaporanByKasusId(kasusId)).map((l) => {
      const user = this.users.get(l.reporterId);
      const cleanName = user?.displayName.trim();
      return {
        id: l.id,
        reporterName: cleanName && cleanName.length > 0 ? cleanName : 'Warga',
        damageType: l.damageType,
        description: l.description,
        createdAt: l.createdAt,
      };
    });

    const evidence = (await this.listBuktiByKasusId(kasusId, false)).map((b) => ({
      id: b.id,
      stage: b.stage,
      mediaKind: b.mediaKind,
      mimeType: b.mimeType,
      url: `https://storage.local/${b.storagePath}`,
      durationSeconds: b.durationSeconds,
      createdAt: b.createdAt,
    }));

    const timeline = this.statusEvents
      .filter((e) => e.kasusId === kasusId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((e) => ({
        id: e.id,
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        actorRole: e.actorRole,
        note: e.note,
        createdAt: e.createdAt,
      }));

    const verifikasi = this.verifikasiMap.get(kasusId);
    const penilaian = this.penilaianMap.get(kasusId);
    const jadwal = this.jadwalMap.get(kasusId);

    return {
      id: k.id,
      damageType: k.damageType,
      lat: k.lat,
      lng: k.lng,
      addressHint: k.addressHint,
      status: k.status,
      priorityScore: k.priorityScore,
      priorityLabel: k.priorityLabel,
      priorityReason: k.priorityReason,
      severity: k.severity,
      distinctReporters: k.distinctReporters,
      rejectedReason: k.rejectedReason,
      createdAt: k.createdAt,
      updatedAt: k.updatedAt,
      reports,
      evidence,
      timeline,
      verificationSummary: verifikasi
        ? {
            severity: verifikasi.severity,
            estimatedDurationHours: verifikasi.estimatedDurationHours,
            isValid: verifikasi.isValid,
            rejectedReason: verifikasi.rejectedReason,
            notes: verifikasi.notes,
            verifiedAt: verifikasi.verifiedAt,
          }
        : null,
      assessmentSummary: penilaian
        ? {
            estimatedDurationHours: penilaian.estimatedDurationHours,
            materialsNeeded: penilaian.materialsNeeded,
            crewSizeNeeded: penilaian.crewSizeNeeded,
            notes: penilaian.notes,
            assessedAt: penilaian.assessedAt,
          }
        : null,
      scheduleSummary: jadwal
        ? {
            scheduledStart: jadwal.scheduledStart,
            scheduledEnd: jadwal.scheduledEnd,
            createdAt: jadwal.createdAt,
          }
        : null,
    };
  }

  async listLaporanByReporter(reporterId: string): Promise<MyLaporanItem[]> {
    const items: MyLaporanItem[] = [];
    for (const laporan of this.laporanMap.values()) {
      if (laporan.reporterId !== reporterId) {
        continue;
      }
      const kasus = this.kasusMap.get(laporan.kasusId);
      if (!kasus) {
        continue;
      }
      const evidenceCount = this.buktiList.filter((b) => b.laporanId === laporan.id).length;
      items.push({
        laporanId: laporan.id,
        kasusId: kasus.id,
        damageType: laporan.damageType,
        description: laporan.description,
        lat: laporan.lat,
        lng: laporan.lng,
        createdAt: laporan.createdAt,
        kasusStatus: kasus.status,
        priorityLabel: kasus.priorityLabel,
        distinctReporters: kasus.distinctReporters,
        wasMerged: laporan.mergedFromKasusId !== null,
        possibleDuplicateOf: kasus.possibleDuplicateOf,
        evidenceCount,
      });
    }
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return items;
  }

  async getUserById(userId: string): Promise<User | null> {
    const found = this.users.get(userId);
    return found ? { ...found } : null;
  }

  async upsertWargaProfile(input: {
    id: string;
    phone: string;
    displayName?: string | null;
    consentAcceptedAt: string;
  }): Promise<User> {
    const existing = this.users.get(input.id);
    if ([...this.users.values()].some((u) => u.id !== input.id && u.phone === input.phone)) {
      throw new PhoneInUseError();
    }
    const now = new Date().toISOString();
    const cleanName = input.displayName?.trim();
    const record: User = existing
      ? {
          ...existing,
          phone: input.phone,
          displayName: cleanName && cleanName.length > 0 ? cleanName : existing.displayName || 'Warga',
          consentAcceptedAt: existing.consentAcceptedAt ?? input.consentAcceptedAt,
          updatedAt: now,
        }
      : {
          id: input.id,
          phone: input.phone,
          email: null,
          displayName: cleanName && cleanName.length > 0 ? cleanName : 'Warga',
          role: 'warga',
          consentAcceptedAt: input.consentAcceptedAt,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        };
    this.users.set(record.id, record);
    return { ...record };
  }

  async createStaffProfile(input: {
    id: string;
    email: string;
    phone?: string | null;
    displayName: string;
    role: StaffRole;
  }): Promise<User> {
    const now = new Date().toISOString();
    const record: User = {
      id: input.id,
      phone: input.phone ?? null,
      email: input.email,
      displayName: input.displayName.trim(),
      role: input.role,
      consentAcceptedAt: now,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    this.users.set(record.id, record);
    return { ...record };
  }

  async logAiRun(input: LogAiRunInput): Promise<AiRun> {
    const record: AiRun = {
      id: randomUUID(),
      feature: input.feature,
      kasusId: input.kasusId ?? null,
      laporanId: input.laporanId ?? null,
      model: input.model,
      latencyMs: Math.max(0, Math.round(input.latencyMs)),
      inputTokens: input.inputTokens ?? 0,
      outputTokens: input.outputTokens ?? 0,
      estimatedCostUsd: input.estimatedCostUsd ?? 0,
      valid: input.valid,
      usedFallback: input.usedFallback ?? false,
      errorCode: input.errorCode ?? null,
      createdAt: new Date().toISOString(),
    };
    this.aiRuns.push(record);
    return { ...record };
  }

  async listAiRunsByKasus(kasusId: string): Promise<AiRun[]> {
    return this.aiRuns
      .filter((item) => item.kasusId === kasusId)
      .map((item) => ({ ...item }));
  }

  async sumEstimatedCostSince(sinceIso: string): Promise<number> {
    const sinceMs = Date.parse(sinceIso);
    return this.aiRuns
      .filter((item) => Date.parse(item.createdAt) >= sinceMs)
      .reduce((sum, item) => sum + item.estimatedCostUsd, 0);
  }

  async clearPossibleDuplicate(kasusId: string): Promise<void> {
    const kasus = this.kasusMap.get(kasusId);
    if (!kasus) {
      return;
    }
    kasus.possibleDuplicateOf = null;
    if (kasus.duplicateFlag === 'possible_duplicate') {
      kasus.duplicateFlag = 'none';
    }
    kasus.updatedAt = new Date().toISOString();
  }

  async logCorrection(input: LogAiCorrectionInput): Promise<AiCorrection> {
    const record: AiCorrection = {
      id: randomUUID(),
      kind: input.kind,
      kasusId: input.kasusId,
      laporanId: input.laporanId ?? null,
      targetKasusId: input.targetKasusId ?? null,
      actorId: input.actorId,
      reason: input.reason,
      before: input.before ?? null,
      after: input.after ?? null,
      createdAt: new Date().toISOString(),
    };
    this.corrections.push(record);
    return { ...record };
  }

  async listCorrectionsByKasus(kasusId: string): Promise<AiCorrection[]> {
    return this.corrections
      .filter((item) => item.kasusId === kasusId || item.targetKasusId === kasusId)
      .map((item) => ({ ...item }));
  }
}
