import type { SupabaseClient } from '@supabase/supabase-js';
import { UPLOAD_LIMITS } from '@/config/constants';
import { ACTIVE_STATUSES } from '@/domain/status';
import type {
  ActiveKasusCandidate,
  AiRun,
  Bukti,
  DamageType,
  Kasus,
  KasusStatus,
  Laporan,
  MyLaporanItem,
  PriorityLabel,
  PrioritySource,
  PublicBuktiItem,
  PublicKasusDetail,
  PublicKasusSummary,
  StaffRole,
  StatusEvent,
  SupportedMediaMime,
  User,
} from '@/domain/types';
import type {
  AiRunRepository,
  CreateBuktiInput,
  CreateKasusInput,
  CreateLaporanInput,
  CreateStatusEventInput,
  KasusRepository,
  LinkLaporanMeta,
  ListPublicKasusFilter,
  LogAiRunInput,
  PaginatedResult,
  SetPriorityOptions,
  SetPriorityResult,
} from './contracts';
import { PhoneInUseError } from './contracts';

export function mapKasusRow(row: Record<string, unknown>): Kasus {
  return {
    id: row.id as string,
    damageType: row.damage_type as DamageType,
    lat: Number(row.lat),
    lng: Number(row.lng),
    addressHint: (row.address_hint as string | null) ?? null,
    status: row.status as KasusStatus,
    priorityScore: Number(row.priority_score),
    priorityLabel: row.priority_label as PriorityLabel,
    priorityReason: row.priority_reason as string,
    prioritySource: row.priority_source as PrioritySource,
    priorityLockedManual: Boolean(row.priority_locked_manual),
    severity: row.severity === null || row.severity === undefined ? null : (Number(row.severity) as Kasus['severity']),
    distinctReporters: Number(row.distinct_reporters),
    possibleDuplicateOf: (row.possible_duplicate_of as string | null) ?? null,
    duplicateFlag: row.duplicate_flag as Kasus['duplicateFlag'],
    assignedVerifierId: (row.assigned_verifier_id as string | null) ?? null,
    assignedEstimatorId: (row.assigned_estimator_id as string | null) ?? null,
    rejectedReason: (row.rejected_reason as string | null) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapLaporanRow(row: Record<string, unknown>): Laporan {
  return {
    id: row.id as string,
    kasusId: row.kasus_id as string,
    reporterId: row.reporter_id as string,
    damageType: row.damage_type as DamageType,
    description: row.description as string,
    lat: Number(row.lat),
    lng: Number(row.lng),
    aiSimilarityScore:
      row.ai_similarity_score === null || row.ai_similarity_score === undefined
        ? null
        : Number(row.ai_similarity_score),
    aiSimilarityReason: (row.ai_similarity_reason as string | null) ?? null,
    mergedFromKasusId: (row.merged_from_kasus_id as string | null) ?? null,
    createdAt: row.created_at as string,
  };
}

function mapBuktiRow(row: Record<string, unknown>): Bukti {
  return {
    id: row.id as string,
    kasusId: row.kasus_id as string,
    laporanId: (row.laporan_id as string | null) ?? null,
    stage: row.stage as Bukti['stage'],
    mediaKind: row.media_kind as Bukti['mediaKind'],
    mimeType: row.mime_type as SupportedMediaMime,
    storagePath: row.storage_path as string,
    sizeBytes: Number(row.size_bytes),
    durationSeconds:
      row.duration_seconds === null || row.duration_seconds === undefined
        ? null
        : Number(row.duration_seconds),
    exifStripped: Boolean(row.exif_stripped),
    hiddenByBoss: Boolean(row.hidden_by_boss),
    hiddenReason: (row.hidden_reason as string | null) ?? null,
    uploadedBy: row.uploaded_by as string,
    createdAt: row.created_at as string,
  };
}

function mapUserRow(row: Record<string, unknown>): User {
  return {
    id: row.id as string,
    phone: (row.phone as string | null) ?? null,
    email: (row.email as string | null) ?? null,
    displayName: row.display_name as string,
    role: row.role as User['role'],
    consentAcceptedAt: (row.consent_accepted_at as string | null) ?? null,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function mapPublicKasusSummary(row: Record<string, unknown>): PublicKasusSummary {
  return {
    id: row.id as string,
    damageType: row.damage_type as DamageType,
    lat: Number(row.lat),
    lng: Number(row.lng),
    addressHint: (row.address_hint as string | null) ?? null,
    status: row.status as KasusStatus,
    priorityScore: Number(row.priority_score),
    priorityLabel: row.priority_label as PriorityLabel,
    priorityReason: row.priority_reason as string,
    severity: row.severity === null || row.severity === undefined ? null : (Number(row.severity) as PublicKasusSummary['severity']),
    distinctReporters: Number(row.distinct_reporters),
    rejectedReason: (row.rejected_reason as string | null) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

export class SupabaseKasusRepository implements KasusRepository, AiRunRepository {
  constructor(private readonly adminClient: SupabaseClient) {}

  async createKasus(input: CreateKasusInput): Promise<Kasus> {
    const { data, error } = await this.adminClient
      .from('kasus')
      .insert({
        damage_type: input.damageType,
        lat: input.lat,
        lng: input.lng,
        address_hint: input.addressHint ?? null,
        priority_score: input.priorityScore ?? 0,
        priority_label: input.priorityLabel ?? 'P4',
        priority_reason: input.priorityReason ?? 'Menunggu analisis prioritas',
        priority_source: input.prioritySource ?? 'baseline',
        possible_duplicate_of: input.possibleDuplicateOf ?? null,
        duplicate_flag: input.duplicateFlag ?? 'none',
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Gagal membuat kasus: ${error?.message ?? 'data kosong'}`);
    }

    return mapKasusRow(data as Record<string, unknown>);
  }

  async createLaporan(input: CreateLaporanInput): Promise<Laporan> {
    const { data, error } = await this.adminClient
      .from('laporan')
      .insert({
        kasus_id: input.kasusId,
        reporter_id: input.reporterId,
        damage_type: input.damageType,
        description: input.description,
        lat: input.lat,
        lng: input.lng,
        ai_similarity_score: input.aiSimilarityScore ?? null,
        ai_similarity_reason: input.aiSimilarityReason ?? null,
        merged_from_kasus_id: input.mergedFromKasusId ?? null,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Gagal membuat laporan: ${error?.message ?? 'data kosong'}`);
    }

    const { error: recountErr } = await this.adminClient.rpc('recount_kasus_reporters', {
      p_kasus_id: input.kasusId,
    });
    if (recountErr) {
      throw new Error(`Gagal menghitung jumlah pelapor kasus: ${recountErr.message}`);
    }
    return mapLaporanRow(data as Record<string, unknown>);
  }

  async findUsedStoragePaths(storagePaths: readonly string[]): Promise<string[]> {
    if (storagePaths.length === 0) {
      return [];
    }
    const { data, error } = await this.adminClient
      .from('bukti')
      .select('storage_path')
      .in('storage_path', [...storagePaths]);

    if (error) {
      throw new Error(`Gagal memeriksa duplikasi file bukti: ${error.message}`);
    }

    return ((data as Array<{ storage_path: string }> | null) ?? []).map((row) => row.storage_path);
  }

  async rollbackReportCreation(ids: { kasusId: string; laporanId?: string }): Promise<void> {
    if (ids.laporanId) {
      await this.adminClient.from('bukti').delete().eq('laporan_id', ids.laporanId);
      await this.adminClient.from('laporan').delete().eq('id', ids.laporanId);
    }
    await this.adminClient.from('status_events').delete().eq('kasus_id', ids.kasusId);
    await this.adminClient.from('kasus').delete().eq('id', ids.kasusId);
  }

  async addBukti(input: CreateBuktiInput): Promise<Bukti> {
    const { data, error } = await this.adminClient
      .from('bukti')
      .insert({
        kasus_id: input.kasusId,
        laporan_id: input.laporanId ?? null,
        stage: input.stage,
        media_kind: input.mediaKind,
        mime_type: input.mimeType,
        storage_path: input.storagePath,
        size_bytes: input.sizeBytes,
        duration_seconds: input.durationSeconds ?? null,
        exif_stripped: input.exifStripped,
        uploaded_by: input.uploadedBy,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Gagal menyimpan bukti: ${error?.message ?? 'data kosong'}`);
    }

    return mapBuktiRow(data as Record<string, unknown>);
  }

  async addStatusEvent(input: CreateStatusEventInput): Promise<StatusEvent> {
    const { data, error } = await this.adminClient
      .from('status_events')
      .insert({
        kasus_id: input.kasusId,
        from_status: input.fromStatus,
        to_status: input.toStatus,
        actor_id: input.actorId,
        actor_role: input.actorRole,
        note: input.note ?? null,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Gagal mencatat riwayat status: ${error?.message ?? 'data kosong'}`);
    }

    return {
      id: data.id as string,
      kasusId: data.kasus_id as string,
      fromStatus: (data.from_status as KasusStatus | null) ?? null,
      toStatus: data.to_status as KasusStatus,
      actorId: data.actor_id as string,
      actorRole: data.actor_role as StatusEvent['actorRole'],
      note: (data.note as string | null) ?? null,
      createdAt: data.created_at as string,
    };
  }

  async findActiveKasusNear(
    lat: number,
    lng: number,
    radiusM: number,
    damageTypes?: readonly DamageType[],
    limit = 5,
  ): Promise<ActiveKasusCandidate[]> {
    const { data, error } = await this.adminClient.rpc('find_active_kasus_near', {
      p_lat: lat,
      p_lng: lng,
      p_radius_m: radiusM,
      p_damage_types: damageTypes && damageTypes.length > 0 ? [...damageTypes] : null,
      p_limit: limit,
    });

    if (error) {
      throw new Error(`Gagal mencari kasus terdekat: ${error.message}`);
    }

    return ((data as Record<string, unknown>[] | null) ?? []).map((row) => ({
      kasusId: row.kasus_id as string,
      damageType: row.damage_type as DamageType,
      lat: Number(row.lat),
      lng: Number(row.lng),
      status: row.status as KasusStatus,
      priorityScore: Number(row.priority_score),
      priorityLabel: row.priority_label as PriorityLabel,
      distinctReporters: Number(row.distinct_reporters),
      distanceMeters: Number(row.distance_meters),
      createdAt: row.created_at as string,
    }));
  }

  async linkLaporan(
    laporanId: string,
    targetKasusId: string,
    meta?: LinkLaporanMeta,
  ): Promise<string> {
    const { data, error } = await this.adminClient.rpc('link_laporan_to_kasus', {
      p_laporan_id: laporanId,
      p_target_kasus_id: targetKasusId,
      p_similarity_score: meta?.similarityScore ?? null,
      p_reason: meta?.reason ?? null,
      p_actor_id: meta?.actorId ?? null,
    });

    if (error || !data) {
      throw new Error(`Gagal menautkan laporan: ${error?.message ?? 'hasil kosong'}`);
    }

    return data as string;
  }

  async unlinkLaporan(
    laporanId: string,
    actorId: string,
    reason: string,
  ): Promise<string> {
    const { data, error } = await this.adminClient.rpc('unlink_laporan_from_kasus', {
      p_laporan_id: laporanId,
      p_actor_id: actorId,
      p_reason: reason,
    });

    if (error || !data) {
      throw new Error(`Gagal memisahkan laporan: ${error?.message ?? 'hasil kosong'}`);
    }

    return data as string;
  }

  async setPriority(
    kasusId: string,
    score: number,
    label: PriorityLabel,
    reason: string,
    source: PrioritySource,
    options?: SetPriorityOptions,
  ): Promise<SetPriorityResult> {
    const { data, error } = await this.adminClient.rpc('set_kasus_priority', {
      p_kasus_id: kasusId,
      p_score: Math.round(score),
      p_label: label,
      p_reason: reason,
      p_source: source,
      p_force_manual: options?.forceManual ?? false,
    });

    if (error) {
      throw new Error(`Gagal mengubah prioritas kasus: ${error.message}`);
    }

    const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;
    return {
      updated: Boolean(row?.updated ?? true),
      skipReason: (row?.skip_reason as string | null) ?? undefined,
    };
  }

  async markPossibleDuplicate(kasusId: string, targetKasusId: string): Promise<void> {
    const { error } = await this.adminClient
      .from('kasus')
      .update({
        possible_duplicate_of: targetKasusId,
        duplicate_flag: 'possible_duplicate',
      })
      .eq('id', kasusId);

    if (error) {
      throw new Error(`Gagal menandai kemungkinan duplikat: ${error.message}`);
    }
  }

  async clearPossibleDuplicate(kasusId: string): Promise<void> {
    const { error } = await this.adminClient
      .from('kasus')
      .update({ possible_duplicate_of: null, duplicate_flag: 'none' })
      .eq('id', kasusId)
      .eq('duplicate_flag', 'possible_duplicate');

    if (error) {
      throw new Error(`Gagal menghapus tanda kemungkinan duplikat: ${error.message}`);
    }
  }

  async getKasusById(kasusId: string): Promise<Kasus | null> {
    const { data, error } = await this.adminClient
      .from('kasus')
      .select('*')
      .eq('id', kasusId)
      .maybeSingle();

    if (error) {
      throw new Error(`Gagal membaca kasus ${kasusId}: ${error.message}`);
    }

    return data ? mapKasusRow(data as Record<string, unknown>) : null;
  }

  async getLaporanById(laporanId: string): Promise<Laporan | null> {
    const { data, error } = await this.adminClient
      .from('laporan')
      .select('*')
      .eq('id', laporanId)
      .maybeSingle();

    if (error) {
      throw new Error(`Gagal membaca laporan ${laporanId}: ${error.message}`);
    }

    return data ? mapLaporanRow(data as Record<string, unknown>) : null;
  }

  async listLaporanByKasusId(kasusId: string): Promise<Laporan[]> {
    const { data, error } = await this.adminClient
      .from('laporan')
      .select('*')
      .eq('kasus_id', kasusId)
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(`Gagal membaca laporan kasus ${kasusId}: ${error.message}`);
    }

    return ((data as Record<string, unknown>[] | null) ?? []).map(mapLaporanRow);
  }

  async listBuktiByKasusId(kasusId: string, includeHidden = false): Promise<Bukti[]> {
    let query = this.adminClient.from('bukti').select('*').eq('kasus_id', kasusId);
    if (!includeHidden) {
      query = query.eq('hidden_by_boss', false);
    }

    const { data, error } = await query.order('created_at', { ascending: true });
    if (error) {
      throw new Error(`Gagal membaca bukti kasus ${kasusId}: ${error.message}`);
    }

    return ((data as Record<string, unknown>[] | null) ?? []).map(mapBuktiRow);
  }

  async listPublicKasus(
    filter: ListPublicKasusFilter = {},
  ): Promise<PaginatedResult<PublicKasusSummary>> {
    const page = Math.max(1, filter.page ?? 1);
    const pageSize = Math.min(50, Math.max(1, filter.pageSize ?? 20));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = this.adminClient
      .from('public_kasus_summary')
      .select('*', { count: 'exact' });

    if (filter.status === 'active') {
      query = query.in('status', [...ACTIVE_STATUSES]);
    } else if (filter.status) {
      query = query.eq('status', filter.status);
    }

    if (filter.damageType) {
      query = query.eq('damage_type', filter.damageType);
    }
    if (filter.priority) {
      query = query.eq('priority_label', filter.priority);
    }

    const { data, count, error } = await query
      .order('priority_score', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw new Error(`Gagal mengambil daftar kasus publik: ${error.message}`);
    }

    const total = count ?? 0;
    const items = await this.withThumbnails(((data as Record<string, unknown>[] | null) ?? []).map(mapPublicKasusSummary));
    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  /**
   * Foto kecil untuk kartu daftar: foto publik pertama tiap kasus (foto laporan didahulukan).
   * Dibaca dari view publik sehingga foto yang disembunyikan koordinator tidak ikut. Gagal di sini
   * hanya membuat kartu tampil tanpa foto, daftar kasus tetap dikirim.
   */
  private async withThumbnails(items: PublicKasusSummary[]): Promise<PublicKasusSummary[]> {
    if (items.length === 0) return items;
    try {
      const { data, error } = await this.adminClient
        .from('public_bukti_summary')
        .select('kasus_id, stage, storage_path')
        .in('kasus_id', items.map((k) => k.id))
        .eq('media_kind', 'photo')
        .order('created_at', { ascending: true });
      if (error) throw new Error(error.message);

      const pathByKasus = new Map<string, string>();
      const rows = (data as Record<string, unknown>[] | null) ?? [];
      for (const row of [...rows.filter((x) => x.stage === 'laporan'), ...rows.filter((x) => x.stage !== 'laporan')]) {
        const id = row.kasus_id as string;
        if (!pathByKasus.has(id)) pathByKasus.set(id, row.storage_path as string);
      }
      if (pathByKasus.size === 0) return items;

      const urlByPath = await this.signPhotoPaths([...pathByKasus.values()]);
      return items.map((k) => ({ ...k, thumbnailUrl: urlByPath.get(pathByKasus.get(k.id) ?? '') ?? null }));
    } catch (err) {
      console.warn('[thumbnail]', err instanceof Error ? err.message : err);
      return items;
    }
  }

  /** URL sementara untuk foto kartu. Kalau gagal, kartu tetap tampil tanpa foto. */
  private async signPhotoPaths(paths: string[]): Promise<Map<string, string>> {
    if (paths.length === 0) return new Map();
    const { data, error } = await this.adminClient.storage.from(UPLOAD_LIMITS.mediaBucket).createSignedUrls(paths, 3600);
    if (error) {
      console.warn('[thumbnail]', error.message);
      return new Map();
    }
    return new Map((data ?? []).flatMap((s) => (s.path && s.signedUrl && !s.error ? [[s.path, s.signedUrl] as const] : [])));
  }

  async getPublicKasusDetail(kasusId: string): Promise<PublicKasusDetail | null> {
    const { data: kasusRow, error: kasusErr } = await this.adminClient
      .from('public_kasus_summary')
      .select('*')
      .eq('id', kasusId)
      .maybeSingle();

    if (kasusErr) {
      throw new Error(`Gagal membaca detail kasus: ${kasusErr.message}`);
    }
    if (!kasusRow) {
      return null;
    }

    const [laporanRes, buktiRes, timelineRes, verifRes, nilaiRes, jadwalRes] = await Promise.all([
      this.adminClient
        .from('public_laporan_summary')
        .select('*')
        .eq('kasus_id', kasusId)
        .order('created_at', { ascending: true }),
      this.adminClient
        .from('public_bukti_summary')
        .select('*')
        .eq('kasus_id', kasusId)
        .order('created_at', { ascending: true }),
      this.adminClient
        .from('public_status_events')
        .select('*')
        .eq('kasus_id', kasusId)
        .order('created_at', { ascending: true }),
      this.adminClient
        .from('public_verifikasi_summary')
        .select('*')
        .eq('kasus_id', kasusId)
        .maybeSingle(),
      this.adminClient
        .from('public_penilaian_summary')
        .select('*')
        .eq('kasus_id', kasusId)
        .maybeSingle(),
      this.adminClient
        .from('public_jadwal_summary')
        .select('*')
        .eq('kasus_id', kasusId)
        .maybeSingle(),
    ]);

    if (
      laporanRes.error ||
      buktiRes.error ||
      timelineRes.error ||
      verifRes.error ||
      nilaiRes.error ||
      jadwalRes.error
    ) {
      throw new Error('Gagal membaca detail publik kasus');
    }

    const evidenceRows = (buktiRes.data as Record<string, unknown>[] | null) ?? [];
    // Signed URL berlaku 1 jam per request GET /api/kasus/[id] agar foto hidden_by_boss tidak pernah dapat diakses
    // lewat URL publik permanen. Satu panggilan untuk semua foto; bukti yang berkasnya tidak ada di storage
    // dilewati (bukan dikirim dengan url kosong) dan dicatat agar datanya bisa dibereskan.
    const paths = evidenceRows.map((row) => row.storage_path as string);
    const signedByPath = new Map<string, string>();
    if (paths.length > 0) {
      const { data: signedList, error: signError } = await this.adminClient.storage
        .from(UPLOAD_LIMITS.mediaBucket)
        .createSignedUrls(paths, 3600);
      if (signError) {
        throw new Error(`Gagal membuat URL bukti kasus ${kasusId}: ${signError.message}`);
      }
      for (const item of signedList ?? []) {
        if (item.path && item.signedUrl && !item.error) signedByPath.set(item.path, item.signedUrl);
      }
    }
    const missing = paths.filter((p) => !signedByPath.has(p));
    if (missing.length > 0) {
      console.warn(`[kasus ${kasusId}] ${missing.length} bukti tanpa berkas di storage dilewati`);
    }

    const evidence: PublicBuktiItem[] = evidenceRows.flatMap((row) => {
      const url = signedByPath.get(row.storage_path as string);
      if (!url) return [];
      return [
        {
          id: row.id as string,
          stage: row.stage as PublicBuktiItem['stage'],
          mediaKind: row.media_kind as PublicBuktiItem['mediaKind'],
          mimeType: row.mime_type as SupportedMediaMime,
          url,
          durationSeconds:
            row.duration_seconds === null || row.duration_seconds === undefined
              ? null
              : Number(row.duration_seconds),
          createdAt: row.created_at as string,
        },
      ];
    });

    const summary = mapPublicKasusSummary(kasusRow as Record<string, unknown>);
    const verif = verifRes.data as Record<string, unknown> | null;
    const nilai = nilaiRes.data as Record<string, unknown> | null;
    const jadwal = jadwalRes.data as Record<string, unknown> | null;

    return {
      ...summary,
      reports: ((laporanRes.data as Record<string, unknown>[] | null) ?? []).map((r) => ({
        id: r.id as string,
        reporterName: r.reporter_name as string,
        damageType: r.damage_type as DamageType,
        description: r.description as string,
        createdAt: r.created_at as string,
      })),
      evidence,
      timeline: ((timelineRes.data as Record<string, unknown>[] | null) ?? []).map((t) => ({
        id: t.id as string,
        fromStatus: (t.from_status as KasusStatus | null) ?? null,
        toStatus: t.to_status as KasusStatus,
        actorRole: t.actor_role as PublicKasusDetail['timeline'][number]['actorRole'],
        note: (t.note as string | null) ?? null,
        createdAt: t.created_at as string,
      })),
      verificationSummary: verif
        ? {
            severity:
              verif.severity === null || verif.severity === undefined
                ? null
                : (Number(verif.severity) as PublicKasusSummary['severity']),
            estimatedDurationHours:
              verif.estimated_duration_hours === null || verif.estimated_duration_hours === undefined
                ? null
                : Number(verif.estimated_duration_hours),
            isValid: Boolean(verif.is_valid),
            rejectedReason: (verif.rejected_reason as string | null) ?? null,
            notes: (verif.notes as string | null) ?? null,
            verifiedAt: verif.verified_at as string,
          }
        : null,
      assessmentSummary: nilai
        ? {
            estimatedDurationHours: Number(nilai.estimated_duration_hours),
            materialsNeeded: nilai.materials_needed as string,
            crewSizeNeeded: Number(nilai.crew_size_needed) as 1 | 2,
            notes: (nilai.notes as string | null) ?? null,
            assessedAt: nilai.assessed_at as string,
          }
        : null,
      scheduleSummary: jadwal
        ? {
            scheduledStart: jadwal.scheduled_start as string,
            scheduledEnd: jadwal.scheduled_end as string,
            createdAt: jadwal.created_at as string,
          }
        : null,
    };
  }

  async listLaporanByReporter(reporterId: string): Promise<MyLaporanItem[]> {
    const { data: laporanRows, error: laporanErr } = await this.adminClient
      .from('laporan')
      .select('id, kasus_id, damage_type, description, lat, lng, merged_from_kasus_id, created_at')
      .eq('reporter_id', reporterId)
      .order('created_at', { ascending: false });

    if (laporanErr) {
      throw new Error(`Gagal mengambil daftar laporan warga: ${laporanErr.message}`);
    }

    const rows = (laporanRows as Record<string, unknown>[] | null) ?? [];
    if (rows.length === 0) {
      return [];
    }

    const kasusIds = Array.from(new Set(rows.map((r) => r.kasus_id as string)));
    const laporanIds = rows.map((r) => r.id as string);

    const [kasusRes, buktiRes] = await Promise.all([
      this.adminClient
        .from('kasus')
        .select('id, status, priority_label, distinct_reporters, possible_duplicate_of')
        .in('id', kasusIds),
      this.adminClient
        .from('bukti')
        .select('laporan_id, media_kind, storage_path, hidden_by_boss')
        .in('laporan_id', laporanIds)
        .order('created_at', { ascending: true }),
    ]);

    if (kasusRes.error) {
      throw new Error(`Gagal membaca status kasus laporan warga: ${kasusRes.error.message}`);
    }
    if (buktiRes.error) {
      throw new Error(`Gagal menghitung bukti laporan warga: ${buktiRes.error.message}`);
    }

    const kasusById = new Map<string, Record<string, unknown>>();
    for (const k of (kasusRes.data as Record<string, unknown>[] | null) ?? []) {
      kasusById.set(k.id as string, k);
    }

    const buktiCountByLaporan = new Map<string, number>();
    const photoByLaporan = new Map<string, string>();
    for (const b of (buktiRes.data as Record<string, unknown>[] | null) ?? []) {
      const lid = b.laporan_id as string | null;
      if (lid) {
        buktiCountByLaporan.set(lid, (buktiCountByLaporan.get(lid) ?? 0) + 1);
        if (b.media_kind === 'photo' && !b.hidden_by_boss && !photoByLaporan.has(lid)) {
          photoByLaporan.set(lid, b.storage_path as string);
        }
      }
    }

    const urlByPath = await this.signPhotoPaths([...photoByLaporan.values()]);

    return rows.map((row) => {
      const kasusData = kasusById.get(row.kasus_id as string);
      return {
        laporanId: row.id as string,
        kasusId: row.kasus_id as string,
        damageType: row.damage_type as DamageType,
        description: row.description as string,
        lat: Number(row.lat),
        lng: Number(row.lng),
        createdAt: row.created_at as string,
        kasusStatus: (kasusData?.status as KasusStatus | undefined) ?? 'DILAPORKAN',
        priorityLabel: (kasusData?.priority_label as PriorityLabel | undefined) ?? 'P4',
        distinctReporters: Number(kasusData?.distinct_reporters ?? 1),
        wasMerged: row.merged_from_kasus_id !== null,
        possibleDuplicateOf: (kasusData?.possible_duplicate_of as string | null | undefined) ?? null,
        evidenceCount: buktiCountByLaporan.get(row.id as string) ?? 0,
        thumbnailUrl: urlByPath.get(photoByLaporan.get(row.id as string) ?? '') ?? null,
      };
    });
  }

  async getUserById(userId: string): Promise<User | null> {
    const { data, error } = await this.adminClient
      .from('users')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (error) {
      throw new Error(`Gagal membaca profil user: ${error.message}`);
    }

    return data ? mapUserRow(data as Record<string, unknown>) : null;
  }

  async upsertWargaProfile(input: {
    id: string;
    phone: string;
    displayName?: string | null;
    consentAcceptedAt: string;
  }): Promise<User> {
    const existing = await this.getUserById(input.id);
    if (existing && existing.role !== 'warga') {
      throw new Error('Akun staff tidak dapat login melalui jalur OTP warga');
    }
    if (existing && !existing.isActive) {
      throw new Error('Akun warga telah dinonaktifkan');
    }

    const cleanName = input.displayName?.trim();
    const nextName =
      cleanName && cleanName.length > 0
        ? cleanName
        : existing?.displayName && existing.displayName.trim().length > 0
          ? existing.displayName
          : 'Warga';

    if (existing) {
      const { data, error } = await this.adminClient
        .from('users')
        .update({
          phone: input.phone,
          display_name: nextName,
          consent_accepted_at: existing.consentAcceptedAt ?? input.consentAcceptedAt,
        })
        .eq('id', input.id)
        .select('*')
        .single();

      if (error || !data) {
        throw new Error(`Gagal memperbarui profil warga: ${error?.message ?? 'data kosong'}`);
      }
      return mapUserRow(data as Record<string, unknown>);
    }

    const { data, error } = await this.adminClient
      .from('users')
      .insert({
        id: input.id,
        phone: input.phone,
        display_name: nextName,
        role: 'warga',
        consent_accepted_at: input.consentAcceptedAt,
        is_active: true,
      })
      .select('*')
      .single();

    if (error?.code === '23505' && error.message.includes('users_phone_key')) {
      throw new PhoneInUseError();
    }
    if (error || !data) {
      throw new Error(`Gagal menyimpan profil warga: ${error?.message ?? 'data kosong'}`);
    }

    return mapUserRow(data as Record<string, unknown>);
  }

  async createStaffProfile(input: {
    id: string;
    email: string;
    phone?: string | null;
    displayName: string;
    role: StaffRole;
  }): Promise<User> {
    const { data, error } = await this.adminClient
      .from('users')
      .insert({
        id: input.id,
        email: input.email,
        phone: input.phone ?? null,
        display_name: input.displayName.trim(),
        role: input.role,
        consent_accepted_at: new Date().toISOString(),
        is_active: true,
      })
      .select('*')
      .single();

    if (error?.code === '23505' && error.message.includes('users_phone_key')) {
      throw new PhoneInUseError();
    }
    if (error || !data) {
      throw new Error(`Gagal menyimpan profil staff: ${error?.message ?? 'data kosong'}`);
    }

    return mapUserRow(data as Record<string, unknown>);
  }

  async logAiRun(input: LogAiRunInput): Promise<AiRun> {
    const { data, error } = await this.adminClient
      .from('ai_runs')
      .insert({
        feature: input.feature,
        kasus_id: input.kasusId ?? null,
        laporan_id: input.laporanId ?? null,
        model: input.model,
        latency_ms: Math.max(0, Math.round(input.latencyMs)),
        input_tokens: input.inputTokens ?? 0,
        output_tokens: input.outputTokens ?? 0,
        estimated_cost_usd: input.estimatedCostUsd ?? 0,
        valid: input.valid,
        used_fallback: input.usedFallback ?? false,
        error_code: input.errorCode ?? null,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Gagal mencatat ai_runs: ${error?.message ?? 'data kosong'}`);
    }

    return {
      id: data.id as string,
      feature: data.feature as AiRun['feature'],
      kasusId: (data.kasus_id as string | null) ?? null,
      laporanId: (data.laporan_id as string | null) ?? null,
      model: data.model as string,
      latencyMs: Number(data.latency_ms),
      inputTokens: Number(data.input_tokens),
      outputTokens: Number(data.output_tokens),
      estimatedCostUsd: Number(data.estimated_cost_usd),
      valid: Boolean(data.valid),
      usedFallback: Boolean(data.used_fallback),
      errorCode: (data.error_code as string | null) ?? null,
      createdAt: data.created_at as string,
    };
  }

  async listAiRunsByKasus(kasusId: string): Promise<AiRun[]> {
    const { data, error } = await this.adminClient
      .from('ai_runs')
      .select('*')
      .eq('kasus_id', kasusId)
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(`Gagal membaca log AI kasus ${kasusId}: ${error.message}`);
    }

    return ((data as Record<string, unknown>[] | null) ?? []).map((row) => ({
      id: row.id as string,
      feature: row.feature as AiRun['feature'],
      kasusId: (row.kasus_id as string | null) ?? null,
      laporanId: (row.laporan_id as string | null) ?? null,
      model: row.model as string,
      latencyMs: Number(row.latency_ms),
      inputTokens: Number(row.input_tokens),
      outputTokens: Number(row.output_tokens),
      estimatedCostUsd: Number(row.estimated_cost_usd),
      valid: Boolean(row.valid),
      usedFallback: Boolean(row.used_fallback),
      errorCode: (row.error_code as string | null) ?? null,
      createdAt: row.created_at as string,
    }));
  }

  async sumEstimatedCostSince(sinceIso: string): Promise<number> {
    // Fungsi SQL sum_ai_cost_since (migrasi 20261212000001) menjumlah di database, bukan di memori server
    const { data, error } = await this.adminClient.rpc('sum_ai_cost_since', { p_since: sinceIso });
    if (error) {
      throw new Error(`Gagal menjumlah biaya AI: ${error.message}`);
    }
    return Number(data ?? 0);
  }
}
