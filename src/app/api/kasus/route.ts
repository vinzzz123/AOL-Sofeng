import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { DAMAGE_TYPES } from '@/config/constants';
import { KASUS_STATUSES } from '@/domain/status';
import { createServerDeps, handleRouteError } from '@/app/api/_lib/http';

const ListKasusQuerySchema = z.object({
  status: z.enum(['active', ...KASUS_STATUSES]).optional(),
  damageType: z.enum(DAMAGE_TYPES).optional(),
  priority: z.enum(['P1', 'P2', 'P3', 'P4']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

export async function GET(request: NextRequest) {
  try {
    const rawParams = {
      status: request.nextUrl.searchParams.get('status') || undefined,
      damageType: request.nextUrl.searchParams.get('damageType') || undefined,
      priority: request.nextUrl.searchParams.get('priority') || undefined,
      page: request.nextUrl.searchParams.get('page') || undefined,
      pageSize: request.nextUrl.searchParams.get('pageSize') || undefined,
    };

    const parsed = ListKasusQuerySchema.parse(rawParams);
    const { repo } = createServerDeps();
    const result = await repo.listPublicKasus(parsed);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
