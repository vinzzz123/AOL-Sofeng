import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requestOtpUseCase } from '@/application/auth';
import { AppError } from '@/application/errors';
import { createSupabaseServerClient } from '@/infrastructure/supabase/client';
import { createServerDeps, handleRouteError, readValidatedJson } from '@/app/api/_lib/http';

const RequestOtpSchema = z.object({
  phone: z.string().min(8).max(20),
});

export async function POST(request: Request) {
  const body = await readValidatedJson(request, RequestOtpSchema);
  if (!body.ok) {
    return body.response;
  }

  try {
    const { rateLimiter } = createServerDeps();
    const supabase = await createSupabaseServerClient();

    const result = await requestOtpUseCase({
      phone: body.data.phone,
      rateLimiter,
      sendOtp: async (normalizedPhone) => {
        const { error } = await supabase.auth.signInWithOtp({
          phone: normalizedPhone,
        });
        if (error) {
          // Pesan penyedia SMS (Supabase/Twilio) berbahasa Inggris dan memuat detail internal seperti ID akun
          // penyedia; pesan asli hanya ditulis ke log server, warga melihat pesan Indonesia (temuan uji sistem 2026-12-19).
          console.warn(JSON.stringify({ scope: 'auth', event: 'otp_send_failed', message: error.message }));
          throw new AppError(
            'OTP_SEND_FAILED',
            400,
            'Kode OTP tidak dapat dikirim ke nomor ini. Periksa nomor HP Anda atau coba lagi nanti.',
          );
        }
      },
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleRouteError(err);
  }
}
