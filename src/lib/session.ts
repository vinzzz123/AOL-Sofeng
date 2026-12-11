import { SupabaseConfigError, createSupabaseServerClient } from '@/infrastructure/supabase/client';

export type SessionState = { status: 'anonymous' } | { status: 'user'; userId: string } | { status: 'unconfigured' };

/** Membaca sesi login di server. 'unconfigured' berarti Supabase belum diisi (mode pengembangan tampilan). */
export async function getSessionState(): Promise<SessionState> {
  // Hanya untuk melihat tampilan saat pengembangan: tidak pernah aktif di production.
  if (process.env.NODE_ENV !== 'production' && process.env.DEV_BYPASS_AUTH === 'true') return { status: 'unconfigured' };
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    return data.user ? { status: 'user', userId: data.user.id } : { status: 'anonymous' };
  } catch (err) {
    if (err instanceof SupabaseConfigError) return { status: 'unconfigured' };
    throw err;
  }
}
