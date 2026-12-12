import { NextResponse } from 'next/server';
import { z } from 'zod';
import { staffLoginUseCase } from '@/application/auth';
import { AppError } from '@/application/errors';
import { createSupabaseServerClient } from '@/infrastructure/supabase/client';
import { createServerDeps, handleRouteError, readValidatedJson } from '@/app/api/_lib/http';

const StaffLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});

export async function POST(request: Request) {
  const body = await readValidatedJson(request, StaffLoginSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    const { repo } = createServerDeps();
    const supabase = await createSupabaseServerClient();

    const result = await staffLoginUseCase({
      email: body.data.email,
      password: body.data.password,
      repo,
      signInWithPassword: async (email, password) => {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error || !data.user) {
          throw new AppError('INVALID_CREDENTIALS', 401, 'Email atau password salah');
        }
        return { userId: data.user.id };
      },
      signOut: async () => {
        await supabase.auth.signOut({ scope: 'local' });
      },
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
