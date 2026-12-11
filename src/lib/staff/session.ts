import { redirect } from 'next/navigation';
import { createServerDeps } from '@/app/api/_lib/http';
import type { StaffRole } from '@/domain/types';
import { SupabaseConfigError, createSupabaseServerClient } from '@/infrastructure/supabase/client';
import { roleHome } from '@/lib/redirect';
import { DEV_PETUGAS_ID } from '@/lib/staff/mock-store';
import type { StaffActor } from '@/lib/staff/types';

const devBypass = () => process.env.NODE_ENV !== 'production' && process.env.DEV_BYPASS_AUTH === 'true';

function devActor(allowed: readonly StaffRole[]): StaffActor {
  const wanted = process.env.DEV_ROLE === 'koordinator' ? 'koordinator' : 'petugas';
  const role = allowed.includes(wanted) ? wanted : (allowed[0] ?? 'petugas');
  return role === 'koordinator'
    ? { id: 'dev-koordinator', role, displayName: 'Koordinator (contoh)' }
    : { id: DEV_PETUGAS_ID, role, displayName: 'Petugas 1 (contoh)' };
}

/**
 * Menjaga halaman staf di server. Belum login -> /masuk?tab=staf; peran salah -> beranda perannya.
 * Saat pengembangan (DEV_BYPASS_AUTH=true atau Supabase belum diisi) memakai aktor contoh.
 */
export async function requireStaff(allowed: readonly StaffRole[]): Promise<StaffActor> {
  if (devBypass()) return devActor(allowed);
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) redirect('/masuk?tab=staf');
    const { repo } = createServerDeps();
    const profile = await repo.getUserById(data.user.id);
    if (!profile || !profile.isActive) redirect('/masuk?tab=staf');
    if (profile.role === 'warga') redirect(roleHome('warga'));
    if (!allowed.includes(profile.role)) redirect(roleHome(profile.role));
    return { id: profile.id, role: profile.role, displayName: profile.displayName };
  } catch (err) {
    if (err instanceof SupabaseConfigError && process.env.NODE_ENV !== 'production') return devActor(allowed);
    throw err;
  }
}
