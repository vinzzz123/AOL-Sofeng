import { NextResponse } from 'next/server';
import { z } from 'zod';
import { CORRECTION_REASON_MAX, splitLaporanUseCase } from '@/application/coordinator-corrections';
import { handleRouteError, readValidatedJson } from '@/app/api/_lib/http';
import { LAPORAN_ID_PATTERN, correctionContext, requireKasusId } from '../../_lib/corrections';

export const maxDuration = 60;

const SplitLaporanSchema = z.object({
  laporanId: z.string().regex(LAPORAN_ID_PATTERN, 'Format ID laporan harus seperti LP-0001'),
  reason: z.string().max(CORRECTION_REASON_MAX),
});

/** FR-44: pisahkan laporan yang salah digabung menjadi kasus baru; kedua kasus dihitung ulang prioritasnya. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const body = await readValidatedJson(request, SplitLaporanSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    const kasusId = requireKasusId((await context.params).id);
    const { actor, deps } = await correctionContext();
    const result = await splitLaporanUseCase({ actor, kasusId, ...body.data }, deps);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
