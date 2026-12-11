import { NextResponse } from 'next/server';
import { z } from 'zod';
import { CORRECTION_REASON_MAX, dismissDuplicateUseCase } from '@/application/coordinator-corrections';
import { handleRouteError, readValidatedJson } from '@/app/api/_lib/http';
import { correctionContext, requireKasusId } from '../../_lib/corrections';

const DismissSchema = z.object({
  reason: z.string().max(CORRECTION_REASON_MAX),
});

/** FR-61/FR-65: koordinator menyatakan kasus bukan duplikat; tanda dari AI dihapus dan keputusannya dicatat. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const body = await readValidatedJson(request, DismissSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    const kasusId = requireKasusId((await context.params).id);
    const { actor, deps } = await correctionContext();
    const result = await dismissDuplicateUseCase({ actor, kasusId, reason: body.data.reason }, deps);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
