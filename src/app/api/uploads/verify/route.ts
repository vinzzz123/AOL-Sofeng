import { NextResponse } from 'next/server';
import { z } from 'zod';
import { UPLOAD_LIMITS } from '@/config/constants';
import { requireAuthenticatedUser } from '@/application/auth';
import { AppError } from '@/application/errors';
import { verifyUploadedFileUseCase } from '@/application/verify-upload';
import { createSupabaseServerClient } from '@/infrastructure/supabase/client';
import { createServerDeps, handleRouteError, readValidatedJson } from '@/app/api/_lib/http';

const VerifyUploadSchema = z.object({
  stagingPath: z.string().min(5).max(300),
  stage: z.enum(['laporan', 'verifikasi', 'selesai']).optional().default('laporan'),
  declaredMimeType: z
    .enum(['image/jpeg', 'image/png', 'image/webp', 'video/mp4'])
    .optional()
    .nullable(),
});

export async function POST(request: Request) {
  const body = await readValidatedJson(request, VerifyUploadSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    const { adminClient, repo } = createServerDeps();
    const supabase = await createSupabaseServerClient();
    const actor = await requireAuthenticatedUser(supabase, repo);

    const result = await verifyUploadedFileUseCase({
      actor,
      stagingPath: body.data.stagingPath,
      stage: body.data.stage,
      declaredMimeType: body.data.declaredMimeType,
      downloadStaging: async (stagingPath) => {
        const { data, error } = await adminClient.storage
          .from(UPLOAD_LIMITS.stagingBucket)
          .download(stagingPath);
        if (error || !data) {
          throw new AppError('STAGING_FILE_NOT_FOUND', 404, 'File staging tidak ditemukan');
        }
        return new Uint8Array(await data.arrayBuffer());
      },
      uploadCleanMedia: async (finalPath, bytes, mimeType) => {
        const { error } = await adminClient.storage
          .from(UPLOAD_LIMITS.mediaBucket)
          .upload(finalPath, bytes, {
            contentType: mimeType,
            upsert: false,
          });
        if (error) {
          console.error('[uploads/verify]', error);
          throw new AppError('MEDIA_STORE_FAILED', 500, 'Gagal menyimpan file bukti yang telah diperiksa');
        }
      },
      removeStaging: async (stagingPath) => {
        await adminClient.storage.from(UPLOAD_LIMITS.stagingBucket).remove([stagingPath]);
      },
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
