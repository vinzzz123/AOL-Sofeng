import type { SupabaseClient } from '@supabase/supabase-js';
import type { AiCorrection } from '@/domain/types';
import type { AiCorrectionRepository, LogAiCorrectionInput } from './contracts';

function mapCorrectionRow(row: Record<string, unknown>): AiCorrection {
  return {
    id: row.id as string,
    kind: row.kind as AiCorrection['kind'],
    kasusId: row.kasus_id as string,
    laporanId: (row.laporan_id as string | null) ?? null,
    targetKasusId: (row.target_kasus_id as string | null) ?? null,
    actorId: row.actor_id as string,
    reason: row.reason as string,
    before: (row.before_value as string | null) ?? null,
    after: (row.after_value as string | null) ?? null,
    createdAt: row.created_at as string,
  };
}

/** Tabel ai_corrections (migrasi 20261212000001): hanya server (service role) yang menulis. */
export class SupabaseAiCorrectionRepository implements AiCorrectionRepository {
  constructor(private readonly adminClient: SupabaseClient) {}

  async logCorrection(input: LogAiCorrectionInput): Promise<AiCorrection> {
    const { data, error } = await this.adminClient
      .from('ai_corrections')
      .insert({
        kind: input.kind,
        kasus_id: input.kasusId,
        laporan_id: input.laporanId ?? null,
        target_kasus_id: input.targetKasusId ?? null,
        actor_id: input.actorId,
        reason: input.reason,
        before_value: input.before ?? null,
        after_value: input.after ?? null,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Gagal mencatat koreksi AI: ${error?.message ?? 'data kosong'}`);
    }
    return mapCorrectionRow(data as Record<string, unknown>);
  }

  async listCorrectionsByKasus(kasusId: string): Promise<AiCorrection[]> {
    // ID masuk ke filter or() PostgREST, jadi formatnya dicek di sini juga, bukan hanya di route
    if (!/^KS-\d{4,}$/.test(kasusId)) {
      throw new Error(`Format ID kasus tidak valid: ${kasusId}`);
    }
    const { data, error } = await this.adminClient
      .from('ai_corrections')
      .select('*')
      .or(`kasus_id.eq.${kasusId},target_kasus_id.eq.${kasusId}`)
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(`Gagal membaca koreksi AI kasus ${kasusId}: ${error.message}`);
    }
    return ((data as Record<string, unknown>[] | null) ?? []).map(mapCorrectionRow);
  }
}
