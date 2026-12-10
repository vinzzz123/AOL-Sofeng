import { NextResponse } from 'next/server';
import { requireAuthenticatedUser } from '@/application/auth';
import { createSupabaseServerClient } from '@/infrastructure/supabase/client';
import { createServerDeps, handleRouteError } from '@/app/api/_lib/http';

export async function GET() {
  try {
    const { repo } = createServerDeps();
    const supabase = await createSupabaseServerClient();
    const actor = await requireAuthenticatedUser(supabase, repo);

    const items = await repo.listLaporanByReporter(actor.id);
    return NextResponse.json({ items }, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
