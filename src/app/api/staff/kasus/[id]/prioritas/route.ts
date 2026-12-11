import { NextResponse } from 'next/server';
import { z } from 'zod';
import { CORRECTION_REASON_MAX, overridePriorityUseCase } from '@/application/coordinator-corrections';
import { handleRouteError, readValidatedJson } from '@/app/api/_lib/http';
import { correctionContext, requireKasusId } from '../../_lib/corrections';

const OverridePrioritySchema = z.object({
  label: z.enum(['P1', 'P2', 'P3', 'P4']),
  reason: z.string().max(CORRECTION_REASON_MAX),
});

/** FR-44/FR-65: koordinator menetapkan prioritas manual; AI tidak akan menimpanya. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const body = await readValidatedJson(request, OverridePrioritySchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    const kasusId = requireKasusId((await context.params).id);
    const { actor, deps } = await correctionContext();
    const result = await overridePriorityUseCase({ actor, kasusId, ...body.data }, deps);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
