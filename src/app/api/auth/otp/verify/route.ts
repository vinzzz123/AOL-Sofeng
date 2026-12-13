import { NextResponse } from 'next/server';
import { z } from 'zod';
import { verifyOtpUseCase } from '@/application/auth';
import { AppError } from '@/application/errors';
import { createSupabaseServerClient } from '@/infrastructure/supabase/client';
import { createServerDeps, handleRouteError, readValidatedJson } from '@/app/api/_lib/http';

const VerifyOtpSchema = z.object({
  phone: z.string().min(8).max(20),
  token: z.string().min(4).max(8),
  displayName: z.string().max(80).optional().nullable(),
  consentAccepted: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  const body = await readValidatedJson(request, VerifyOtpSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    const { repo } = createServerDeps();
    const supabase = await createSupabaseServerClient();

    const result = await verifyOtpUseCase({
      phone: body.data.phone,
      token: body.data.token,
      displayName: body.data.displayName,
      consentAccepted: body.data.consentAccepted,
      repo,
      signOut: async () => {
        await supabase.auth.signOut({ scope: 'local' });
      },
      verifyOtp: async (normalizedPhone, token) => {
        const { data, error } = await supabase.auth.verifyOtp({
          phone: normalizedPhone,
          token,
          type: 'sms',
        });
        if (error || !data.user) {
          // Pesan Supabase Auth berbahasa Inggris ("Token has expired or is invalid"); warga selalu melihat pesan Indonesia.
          throw new AppError('OTP_VERIFY_FAILED', 401, 'Kode OTP salah atau sudah kedaluwarsa. Periksa kode atau minta kode baru.');
        }
        return { userId: data.user.id };
      },
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
