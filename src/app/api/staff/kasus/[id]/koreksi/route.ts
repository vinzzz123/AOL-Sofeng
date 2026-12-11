import { NextResponse } from 'next/server';
import { requireRole } from '@/application/auth';
import { handleRouteError } from '@/app/api/_lib/http';
import { correctionContext, requireKasusId } from '../../_lib/corrections';

/** FR-65/NFR-08: riwayat koreksi koordinator atas hasil AI untuk satu kasus (khusus koordinator). */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const kasusId = requireKasusId((await context.params).id);
    const { actor, deps } = await correctionContext();
    requireRole(actor, ['koordinator']);
    const items = await deps.corrections.listCorrectionsByKasus(kasusId);
    return NextResponse.json({ items }, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
