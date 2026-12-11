import { createServerDeps } from '@/app/api/_lib/http';
import { maskPhoneNumber } from '@/application/auth';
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

export interface HeaderAccount {
  role: 'warga' | 'petugas' | 'koordinator';
  label: string;
}

const ROLE_LABELS = { petugas: 'Petugas', koordinator: 'Koordinator' } as const;

/** Info akun untuk navbar. Tamu atau galat apa pun menghasilkan null (navbar tamu). */
export async function getHeaderAccount(): Promise<HeaderAccount | null> {
  if (process.env.NODE_ENV !== 'production' && process.env.DEV_BYPASS_AUTH === 'true') {
    // Pratinjau tampilan: DEV_ACCOUNT=warga|petugas|koordinator; tanpa itu navbar tamu.
    const dev = process.env.DEV_ACCOUNT;
    if (dev === 'warga') return { role: 'warga', label: '0812 •••• 7890' };
    if (dev === 'petugas' || dev === 'koordinator') return { role: dev, label: ROLE_LABELS[dev] };
    return null;
  }
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return null;
    const profile = await createServerDeps().repo.getUserById(data.user.id);
    if (!profile || !profile.isActive) return null;
    if (profile.role === 'warga') {
      const named = profile.displayName && profile.displayName !== 'Warga';
      return { role: 'warga', label: named ? profile.displayName : profile.phone ? maskPhoneNumber(profile.phone) : 'Akun saya' };
    }
    return { role: profile.role, label: ROLE_LABELS[profile.role] };
  } catch {
    return null;
  }
}
