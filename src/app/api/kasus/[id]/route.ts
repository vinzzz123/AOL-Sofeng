import { NextRequest, NextResponse } from 'next/server';
import { AppError } from '@/application/errors';
import { createServerDeps, handleRouteError } from '@/app/api/_lib/http';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!/^KS-\d{4,}$/.test(id)) {
      throw new AppError('INVALID_KASUS_ID', 400, 'Format ID kasus harus seperti KS-0001');
    }

    const { repo } = createServerDeps();
    const detail = await repo.getPublicKasusDetail(id);
    if (!detail) {
      throw new AppError('KASUS_NOT_FOUND', 404, `Kasus ${id} tidak ditemukan`);
    }

    return NextResponse.json(detail, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
