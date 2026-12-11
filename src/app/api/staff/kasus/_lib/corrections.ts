import { after } from 'next/server';
import { requireAuthenticatedUser } from '@/application/auth';
import type { CorrectionDeps } from '@/application/coordinator-corrections';
import { AppError } from '@/application/errors';
import type { User } from '@/domain/types';
import { createSupabaseServerClient } from '@/infrastructure/supabase/client';
import { createServerDeps } from '@/app/api/_lib/http';

export const KASUS_ID_PATTERN = /^KS-\d{4,}$/;
export const LAPORAN_ID_PATTERN = /^LP-\d{4,}$/;

export function requireKasusId(id: string): string {
  if (!KASUS_ID_PATTERN.test(id)) {
    throw new AppError('INVALID_KASUS_ID', 400, 'Format ID kasus harus seperti KS-0001');
  }
  return id;
}

/**
 * Konteks route koreksi koordinator: pengguna yang login (peran dicek lagi di use case dan di RLS),
 * dependensi server, dan hitung ulang prioritas yang dijadwalkan lewat after().
 */
export async function correctionContext(): Promise<{ actor: User; deps: CorrectionDeps }> {
  const { repo, aiRuns, corrections, aiService } = createServerDeps();
  const supabase = await createSupabaseServerClient();
  const actor = await requireAuthenticatedUser(supabase, repo);
  return {
    actor,
    deps: {
      repo,
      aiRuns,
      corrections,
      aiService,
      scheduleBackground: (task) => {
        after(task);
      },
    },
  };
}
