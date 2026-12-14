import type { SupabaseClient } from '@supabase/supabase-js';
import { UPLOAD_LIMITS } from '@/config/constants';
import type { KasusStatus, StaffRole } from '@/domain/types';
import { mapKasusRow } from './supabase-kasus-repository';
import {
  StaffWriteError,
  type ScheduledSlot,
  type StaffHistoryRow,
  type StaffKasusRecord,
  type StaffLaporanRow,
  type StaffMember,
  type StaffPhoto,
  type StaffWorkflowRepository,
  type StaffWriteErrorCode,
} from './staff-contracts';

const WRITE_CODES: readonly StaffWriteErrorCode[] = [
  'FORBIDDEN',
  'KASUS_NOT_FOUND',
  'STATUS_CHANGED',
  'NOT_ASSIGNED',
  'INVALID_WORKER',
  'NOT_AWAITING_ASSIGNMENT',
  'ALREADY_ASSESSED',
  'NOT_ASSESSED',
  'INVALID_SCHEDULE',
  'SCHEDULE_CONFLICT',
  'FINISH_EVIDENCE_REQUIRED',
  'REASON_REQUIRED',
  'INVALID_EVIDENCE',
  'PREREQUISITE_MISSING',
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function requireUuid(value: string, code: StaffWriteErrorCode): void {
  if (!UUID_RE.test(value)) throw new StaffWriteError(code);
}

// Kolom kasus plus data kerja staf dalam satu kueri (tanpa N+1).
const RECORD_SELECT = `*,
  verifikasi(gps_warning_flag),
  penilaian(estimated_duration_hours, crew_size_needed, estimated_cost_idr, materials_needed),
  jadwal(scheduled_start, scheduled_end, jadwal_petugas(petugas_id))`;

type Row = Record<string, unknown>;

/** PostgREST mengembalikan relasi satu-ke-satu sebagai objek, kadang sebagai larik satu elemen. */
function one(value: unknown): Row | null {
  if (Array.isArray(value)) return (value[0] as Row | undefined) ?? null;
  return (value as Row | null) ?? null;
}

function mapRecord(row: Row): StaffKasusRecord {
  const verifikasi = one(row.verifikasi);
  const penilaian = one(row.penilaian);
  const jadwal = one(row.jadwal);
  const crew = (jadwal?.jadwal_petugas as Row[] | undefined) ?? [];
  return {
    kasus: mapKasusRow(row),
    gpsFlagged: Boolean(verifikasi?.gps_warning_flag),
    assessment: penilaian
      ? {
          durationHours: Number(penilaian.estimated_duration_hours),
          crewSize: Number(penilaian.crew_size_needed) === 2 ? 2 : 1,
          costRp: Number(penilaian.estimated_cost_idr),
          materials: String(penilaian.materials_needed),
        }
      : null,
    schedule: jadwal
      ? { start: String(jadwal.scheduled_start), end: String(jadwal.scheduled_end), workerIds: crew.map((c) => String(c.petugas_id)) }
      : null,
  };
}

function fail(action: string, message: string): never {
  throw new Error(`Gagal ${action}: ${message}`);
}

/** Galat RPC dengan kode dari migrasi staff_workflow menjadi StaffWriteError; galat lain tetap galat sistem. */
function rethrowRpc(action: string, error: { message: string }): never {
  const code = WRITE_CODES.find((c) => error.message === c || error.message.startsWith(`${c}`));
  if (code) throw new StaffWriteError(code);
  fail(action, error.message);
}

function photoParams(photo: StaffPhoto | null) {
  return {
    p_photo_path: photo?.storagePath ?? null,
    p_photo_mime: photo?.mimeType ?? null,
    p_photo_size: photo?.sizeBytes ?? null,
    p_photo_exif_stripped: photo?.exifStripped ?? null,
  };
}

export class SupabaseStaffRepository implements StaffWorkflowRepository {
  constructor(private readonly adminClient: SupabaseClient) {}

  /** URL bukti untuk layar staf. Berkas yang tidak ada di storage tidak masuk ke peta hasil. */
  async signEvidenceUrls(paths: string[]): Promise<Map<string, string>> {
    const urls = new Map<string, string>();
    if (paths.length === 0) return urls;
    const { data, error } = await this.adminClient.storage.from(UPLOAD_LIMITS.mediaBucket).createSignedUrls(paths, 3600);
    if (error) {
      // Halaman kasus tetap harus bisa dibuka walau storage sedang bermasalah.
      console.error('[staff-evidence]', error.message);
      return urls;
    }
    for (const item of data ?? []) {
      if (item.path && item.signedUrl && !item.error) urls.set(item.path, item.signedUrl);
    }
    return urls;
  }

  async getRecord(kasusId: string): Promise<StaffKasusRecord | null> {
    const { data, error } = await this.adminClient.from('kasus').select(RECORD_SELECT).eq('id', kasusId).maybeSingle();
    if (error) fail(`membaca kasus ${kasusId}`, error.message);
    return data ? mapRecord(data as Row) : null;
  }

  async listOpenRecords(limit: number): Promise<StaffKasusRecord[]> {
    const { data, error } = await this.adminClient
      .from('kasus')
      .select(RECORD_SELECT)
      .not('status', 'in', '("SELESAI","DITOLAK")')
      .order('priority_score', { ascending: false })
      .limit(limit);
    if (error) fail('membaca kasus aktif', error.message);
    return ((data as Row[] | null) ?? []).map(mapRecord);
  }

  async listActiveStaff(): Promise<StaffMember[]> {
    const { data, error } = await this.adminClient
      .from('users')
      .select('id, display_name, role')
      .in('role', ['petugas', 'koordinator'])
      .eq('is_active', true)
      .order('display_name', { ascending: true });
    if (error) fail('membaca daftar staf', error.message);
    return ((data as Row[] | null) ?? []).map((u) => ({
      id: String(u.id),
      displayName: (u.display_name as string | null)?.trim() || 'Petugas',
      role: u.role as StaffRole,
    }));
  }

  async listScheduledSlots(fromIso: string, toIso: string): Promise<ScheduledSlot[]> {
    // Jadwal yang beririsan dengan [fromIso, toIso) untuk kasus yang masih dijadwalkan atau dikerjakan.
    const { data, error } = await this.adminClient
      .from('jadwal')
      .select('kasus_id, scheduled_start, scheduled_end, jadwal_petugas(petugas_id), kasus!inner(status)')
      .lt('scheduled_start', toIso)
      .gt('scheduled_end', fromIso)
      .in('kasus.status', ['DIJADWALKAN', 'DIKERJAKAN']);
    if (error) fail('membaca jadwal', error.message);
    return ((data as Row[] | null) ?? []).flatMap((j) =>
      ((j.jadwal_petugas as Row[] | undefined) ?? []).map((p) => ({
        kasusId: String(j.kasus_id),
        workerId: String(p.petugas_id),
        start: String(j.scheduled_start),
        end: String(j.scheduled_end),
      })),
    );
  }

  async listLaporan(kasusId: string): Promise<StaffLaporanRow[]> {
    const { data, error } = await this.adminClient
      .from('laporan')
      .select('id, description, created_at, reporter:users!laporan_reporter_id_fkey(display_name, phone)')
      .eq('kasus_id', kasusId)
      .order('created_at', { ascending: true });
    if (error) fail(`membaca laporan kasus ${kasusId}`, error.message);
    return ((data as Row[] | null) ?? []).map((l) => {
      const reporter = one(l.reporter);
      return {
        id: String(l.id),
        reporterName: (reporter?.display_name as string | null)?.trim() || 'Warga',
        reporterPhone: (reporter?.phone as string | null) ?? null,
        description: String(l.description),
        createdAt: String(l.created_at),
      };
    });
  }

  async listHistory(kasusId: string): Promise<StaffHistoryRow[]> {
    const columns = 'kasus_id, created_at, from_status, to_status, note, actor_role, actor:users!status_events_actor_id_fkey(display_name)';
    // Penggabungan otomatis oleh AI dicatat sebagai penutupan kasus sumber (actor_role system), bukan di kasus
    // tujuan; ambil juga peristiwa itu supaya koordinator melihat laporan mana yang digabung AI dan alasannya.
    const { data: sources, error: sourceError } = await this.adminClient
      .from('kasus')
      .select('id')
      .eq('possible_duplicate_of', kasusId)
      .eq('duplicate_flag', 'merged');
    if (sourceError) fail(`membaca kasus yang digabung ke ${kasusId}`, sourceError.message);
    const sourceIds = ((sources as Row[] | null) ?? []).map((s) => String(s.id));

    const [own, merged] = await Promise.all([
      this.adminClient.from('status_events').select(columns).eq('kasus_id', kasusId).order('created_at', { ascending: false }).limit(100),
      sourceIds.length > 0
        ? this.adminClient.from('status_events').select(columns).in('kasus_id', sourceIds).eq('actor_role', 'system').eq('to_status', 'DITOLAK')
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (own.error) fail(`membaca riwayat kasus ${kasusId}`, own.error.message);
    if (merged.error) fail(`membaca riwayat penggabungan ${kasusId}`, merged.error.message);
    return [...((own.data as Row[] | null) ?? []), ...((merged.data as Row[] | null) ?? [])].map((e) => ({
      kasusId: String(e.kasus_id),
      actorRole: String(e.actor_role),
      at: String(e.created_at),
      actorName: (one(e.actor)?.display_name as string | null)?.trim() || 'Sistem',
      fromStatus: (e.from_status as KasusStatus | null) ?? null,
      toStatus: e.to_status as KasusStatus,
      note: (e.note as string | null) ?? null,
    }));
  }

  async assign(input: { kasusId: string; expectedStatus: KasusStatus; kind: 'verifikasi' | 'penilaian'; petugasId: string; actorId: string; note: string | null }): Promise<void> {
    requireUuid(input.actorId, 'FORBIDDEN');
    requireUuid(input.petugasId, 'INVALID_WORKER');
    const { error } = await this.adminClient.rpc('staff_assign', {
      p_kasus_id: input.kasusId,
      p_expected_status: input.expectedStatus,
      p_kind: input.kind,
      p_petugas_id: input.petugasId,
      p_actor_id: input.actorId,
      p_note: input.note,
    });
    if (error) rethrowRpc('menugaskan petugas', error);
  }

  async submitVerification(input: Parameters<StaffWorkflowRepository['submitVerification']>[0]): Promise<void> {
    requireUuid(input.petugasId, 'INVALID_WORKER');
    const { error } = await this.adminClient.rpc('staff_submit_verification', {
      p_kasus_id: input.kasusId,
      p_petugas_id: input.petugasId,
      p_is_valid: input.isValid,
      p_severity: input.severity,
      p_duration: input.durationHours,
      p_notes: input.notes,
      p_rejected_reason: input.rejectedReason,
      p_lat: input.lat,
      p_lng: input.lng,
      p_distance: input.distanceMeters,
      p_gps_flag: input.gpsFlagged,
      ...photoParams(input.photo),
    });
    if (error) rethrowRpc('menyimpan verifikasi', error);
  }

  async submitAssessment(input: Parameters<StaffWorkflowRepository['submitAssessment']>[0]): Promise<void> {
    requireUuid(input.petugasId, 'INVALID_WORKER');
    const { error } = await this.adminClient.rpc('staff_submit_assessment', {
      p_kasus_id: input.kasusId,
      p_petugas_id: input.petugasId,
      p_duration: input.durationHours,
      p_cost: input.costRp,
      p_materials: input.materials,
      p_crew: input.crewSize,
      p_notes: input.notes,
    });
    if (error) rethrowRpc('menyimpan penilaian', error);
  }

  async schedule(input: { kasusId: string; startIso: string; endIso: string; actorId: string; workerIds: string[] }): Promise<void> {
    requireUuid(input.actorId, 'FORBIDDEN');
    for (const workerId of input.workerIds) requireUuid(workerId, 'INVALID_WORKER');
    const { error } = await this.adminClient.rpc('staff_schedule', {
      p_kasus_id: input.kasusId,
      p_start: input.startIso,
      p_end: input.endIso,
      p_actor_id: input.actorId,
      p_worker_ids: input.workerIds,
    });
    if (error) rethrowRpc('menyimpan jadwal', error);
  }

  async startRepair(kasusId: string, petugasId: string): Promise<void> {
    requireUuid(petugasId, 'INVALID_WORKER');
    const { error } = await this.adminClient.rpc('staff_start_repair', { p_kasus_id: kasusId, p_petugas_id: petugasId });
    if (error) rethrowRpc('memulai perbaikan', error);
  }

  async finishRepair(input: Parameters<StaffWorkflowRepository['finishRepair']>[0]): Promise<void> {
    requireUuid(input.petugasId, 'INVALID_WORKER');
    const { error } = await this.adminClient.rpc('staff_finish_repair', {
      p_kasus_id: input.kasusId,
      p_petugas_id: input.petugasId,
      p_note: input.note,
      p_actual_hours: input.actualHours,
      p_actual_cost: input.actualCostRp,
      ...photoParams(input.photo),
    });
    if (error) rethrowRpc('menyelesaikan perbaikan', error);
  }

  async changeStatus(input: { kasusId: string; expectedStatus: KasusStatus; to: KasusStatus; actorId: string; reason: string }): Promise<void> {
    requireUuid(input.actorId, 'FORBIDDEN');
    const { error } = await this.adminClient.rpc('staff_change_status', {
      p_kasus_id: input.kasusId,
      p_expected_status: input.expectedStatus,
      p_to_status: input.to,
      p_actor_id: input.actorId,
      p_reason: input.reason,
    });
    if (error) rethrowRpc('mengubah status', error);
  }

  async setEvidenceHidden(input: { kasusId: string; buktiId: string; hidden: boolean; reason: string | null }): Promise<boolean> {
    requireUuid(input.buktiId, 'INVALID_EVIDENCE');
    const { data, error } = await this.adminClient
      .from('bukti')
      .update({ hidden_by_boss: input.hidden, hidden_reason: input.hidden ? input.reason : null })
      .eq('id', input.buktiId)
      .eq('kasus_id', input.kasusId)
      .select('id');
    if (error) fail('mengubah tampilan foto', error.message);
    return ((data as Row[] | null) ?? []).length > 0;
  }
}
