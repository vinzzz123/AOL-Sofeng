import { NextResponse } from 'next/server';
import { z } from 'zod';
import { UPLOAD_LIMITS } from '@/config/constants';
import { requireAuthenticatedUser } from '@/application/auth';
import { AppError } from '@/application/errors';
import { signUploadUrlUseCase } from '@/application/verify-upload';
import { createSupabaseServerClient } from '@/infrastructure/supabase/client';
import { createServerDeps, handleRouteError, readValidatedJson } from '@/app/api/_lib/http';

const SignUploadSchema = z.object({
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'video/mp4']),
  sizeBytes: z.number().int().positive(),
  stage: z.enum(['laporan', 'verifikasi', 'selesai']).optional().default('laporan'),
});

export async function POST(request: Request) {
  const body = await readValidatedJson(request, SignUploadSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    const { adminClient, repo } = createServerDeps();
    const supabase = await createSupabaseServerClient();
    const actor = await requireAuthenticatedUser(supabase, repo);

    const result = await signUploadUrlUseCase({
      actor,
      mimeType: body.data.mimeType,
      sizeBytes: body.data.sizeBytes,
      stage: body.data.stage,
      createSignedUploadUrl: async (stagingPath) => {
        const { data, error } = await adminClient.storage
          .from(UPLOAD_LIMITS.stagingBucket)
          .createSignedUploadUrl(stagingPath);
        if (error || !data) {
          console.error('[uploads/sign]', error);
          throw new AppError('SIGN_UPLOAD_FAILED', 500, 'Gagal menyiapkan tautan unggahan file');
        }
        return {
          signedUrl: data.signedUrl,
          token: data.token,
          path: data.path,
        };
      },
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
