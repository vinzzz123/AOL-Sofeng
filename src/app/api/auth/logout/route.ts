import { NextResponse } from 'next/server';
import { AppError } from '@/application/errors';
import { createSupabaseServerClient } from '@/infrastructure/supabase/client';
import { handleRouteError } from '@/app/api/_lib/http';

/**
 * Keluar dari sesi di perangkat ini saja (scope local): sesi di HP atau browser lain tetap aktif.
 * Cookie sesi dihapus lewat client SSR, jadi HP bersama tidak lagi masuk sebagai warga sebelumnya.
 */
export async function POST() {
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      throw new AppError('LOGOUT_FAILED', 502, 'Gagal keluar. Coba lagi.');
    }
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
