import { NextResponse } from 'next/server';
import { z } from 'zod';
import { CORRECTION_REASON_MAX, confirmDuplicateMergeUseCase } from '@/application/coordinator-corrections';
import { handleRouteError, readValidatedJson } from '@/app/api/_lib/http';
import { KASUS_ID_PATTERN, correctionContext, requireKasusId } from '../../_lib/corrections';

export const maxDuration = 60;

const MergeSchema = z.object({
  // Kosong = kasus yang ditandai AI sebagai kemungkinan duplikat (possibleDuplicateOf)
  targetKasusId: z.string().regex(KASUS_ID_PATTERN, 'Format ID kasus harus seperti KS-0001').optional().nullable(),
  reason: z.string().max(CORRECTION_REASON_MAX),
});

/** FR-61/FR-65: koordinator mengonfirmasi kemungkinan duplikat; semua laporan kasus ini pindah ke kasus tujuan. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const body = await readValidatedJson(request, MergeSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    const kasusId = requireKasusId((await context.params).id);
    const { actor, deps } = await correctionContext();
    const result = await confirmDuplicateMergeUseCase({ actor, kasusId, ...body.data }, deps);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
