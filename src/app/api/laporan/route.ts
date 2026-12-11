import { after, NextResponse } from 'next/server';
import { z } from 'zod';
import { DAMAGE_TYPES, UPLOAD_LIMITS } from '@/config/constants';
import { requireAuthenticatedUser } from '@/application/auth';
import { submitReportUseCase } from '@/application/submit-report';
import { createSupabaseServerClient } from '@/infrastructure/supabase/client';
import { createServerDeps, handleRouteError, readValidatedJson } from '@/app/api/_lib/http';

// AI berjalan lewat after() di fungsi yang sama; dua panggilan Claude (duplikat + urgensi) butuh waktu lebih dari bawaan
export const maxDuration = 60;

const CreateLaporanSchema = z.object({
  damageType: z.enum(DAMAGE_TYPES),
  description: z.string().min(3).max(2000),
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
  addressHint: z.string().max(200).optional().nullable(),
  attachmentTokens: z
    .array(z.string().min(10))
    .min(UPLOAD_LIMITS.minFiles)
    .max(UPLOAD_LIMITS.maxFiles),
});

export async function POST(request: Request) {
  const body = await readValidatedJson(request, CreateLaporanSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    const { repo, aiRuns, rateLimiter, aiService } = createServerDeps();
    const supabase = await createSupabaseServerClient();
    const actor = await requireAuthenticatedUser(supabase, repo);

    const result = await submitReportUseCase(
      {
        actor,
        damageType: body.data.damageType,
        description: body.data.description,
        lat: body.data.lat,
        lng: body.data.lng,
        addressHint: body.data.addressHint,
        attachmentTokens: body.data.attachmentTokens,
      },
      {
        repo,
        aiRuns,
        rateLimiter,
        aiService,
        scheduleBackground: (task) => {
          after(task);
        },
      },
    );

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
