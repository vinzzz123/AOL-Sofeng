import { createServerDeps } from '@/app/api/_lib/http';
import type { PublicKasusSummary } from '@/domain/types';
import { SupabaseConfigError } from '@/infrastructure/supabase/client';
import { DEV_KASUS } from '@/lib/dev-fixtures';
import { filterKasus, type ListQuery } from '@/lib/kasus-query';

export interface KasusListResult {
  items: PublicKasusSummary[];
  /** 'contoh' berarti Supabase belum dikonfigurasi dan data contoh dipakai. */
  source: 'api' | 'contoh';
}

/** Mengambil daftar kasus publik (maks 50) lewat repository server; jatuh ke data contoh jika env belum diisi. */
export async function loadKasus(query: ListQuery): Promise<KasusListResult> {
  try {
    const { repo } = createServerDeps();
    const result = await repo.listPublicKasus({
      status: query.status,
      damageType: query.damageType,
      priority: query.priority,
      page: 1,
      pageSize: 50,
    });
    return { items: result.items, source: 'api' };
  } catch (err) {
    if (err instanceof SupabaseConfigError) return { items: filterKasus(DEV_KASUS, query), source: 'contoh' };
    throw err;
  }
}
