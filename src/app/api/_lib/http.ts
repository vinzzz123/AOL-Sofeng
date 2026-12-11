import { NextResponse } from 'next/server';
import { z } from 'zod';
import { isAppError } from '@/application/errors';
import { SupabaseConfigError } from '@/infrastructure/supabase/client';
import { createSupabaseAdminClient } from '@/infrastructure/supabase/admin';
import { SupabaseKasusRepository } from '@/infrastructure/repositories/supabase-kasus-repository';
import { SupabaseRateLimitRepository } from '@/infrastructure/repositories/rate-limiter';
import { SupabaseAiCorrectionRepository } from '@/infrastructure/repositories/supabase-ai-correction-repository';
import { createAiService } from '@/infrastructure/ai/factory';

export async function readValidatedJson<T extends z.ZodTypeAny>(
  request: Request,
  schema: T,
): Promise<
  | { ok: true; data: z.infer<T> }
  | { ok: false; response: NextResponse }
> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: { code: 'INVALID_JSON', message: 'Body permintaan harus berupa JSON valid' } },
        { status: 400 },
      ),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Input permintaan tidak valid',
            details: parsed.error.flatten().fieldErrors,
          },
        },
        { status: 400 },
      ),
    };
  }

  return { ok: true, data: parsed.data };
}

export function handleRouteError(err: unknown): NextResponse {
  if (isAppError(err)) {
    const headers: Record<string, string> = {};
    const retryAfter = err.details?.retryAfterSeconds;
    if (err.status === 429 && typeof retryAfter === 'number') {
      headers['Retry-After'] = String(retryAfter);
    }

    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      },
      { status: err.status, headers },
    );
  }

  if (err instanceof z.ZodError) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Input permintaan tidak valid',
          details: err.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  if (err instanceof SupabaseConfigError) {
    return NextResponse.json(
      {
        error: {
          code: 'SUPABASE_NOT_CONFIGURED',
          message: err.message,
        },
      },
      { status: 503 },
    );
  }

  console.error('[API Internal Error]', err);
  return NextResponse.json(
    {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Terjadi kesalahan internal server',
      },
    },
    { status: 500 },
  );
}

export function createServerDeps() {
  const adminClient = createSupabaseAdminClient();
  const repo = new SupabaseKasusRepository(adminClient);
  const rateLimiter = new SupabaseRateLimitRepository(adminClient);
  const corrections = new SupabaseAiCorrectionRepository(adminClient);
  const aiService = createAiService({ adminClient, aiRuns: repo });
  return { adminClient, repo, aiRuns: repo, rateLimiter, corrections, aiService };
}
