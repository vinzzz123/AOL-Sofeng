import { createServerDeps } from '@/app/api/_lib/http';
import type { PublicKasusDetail } from '@/domain/types';
import { SupabaseConfigError } from '@/infrastructure/supabase/client';
import { buildDevDetail } from '@/lib/dev-fixtures';

export interface KasusDetailResult {
  detail: PublicKasusDetail | null;
  source: 'api' | 'contoh';
}

export async function loadKasusDetail(id: string): Promise<KasusDetailResult> {
  try {
    const { repo } = createServerDeps();
    return { detail: await repo.getPublicKasusDetail(id), source: 'api' };
  } catch (err) {
    if (err instanceof SupabaseConfigError) return { detail: buildDevDetail(id), source: 'contoh' };
    throw err;
  }
}
