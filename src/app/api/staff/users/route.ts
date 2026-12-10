import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createStaffUserUseCase, requireAuthenticatedUser } from '@/application/auth';
import { AppError } from '@/application/errors';
import { createSupabaseServerClient } from '@/infrastructure/supabase/client';
import { createServerDeps, handleRouteError, readValidatedJson } from '@/app/api/_lib/http';

const CreateStaffUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(200),
  displayName: z.string().min(2).max(80),
  role: z.enum(['petugas', 'koordinator']),
  phone: z.string().min(8).max(20).optional().nullable(),
});

export async function POST(request: Request) {
  const body = await readValidatedJson(request, CreateStaffUserSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    const { adminClient, repo } = createServerDeps();
    const supabase = await createSupabaseServerClient();
    const actor = await requireAuthenticatedUser(supabase, repo);

    const result = await createStaffUserUseCase({
      actor,
      email: body.data.email,
      password: body.data.password,
      displayName: body.data.displayName,
      role: body.data.role,
      phone: body.data.phone ?? null,
      repo,
      createAuthUser: async ({ email, password, displayName, role }) => {
        const { data, error } = await adminClient.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { role, display_name: displayName },
        });
        if (error || !data.user) {
          throw new AppError('CREATE_STAFF_FAILED', 400, error?.message ?? 'Gagal membuat akun auth staff');
        }
        return { userId: data.user.id };
      },
      deleteAuthUser: async (userId) => {
        await adminClient.auth.admin.deleteUser(userId);
      },
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
