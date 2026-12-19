import { afterEach, describe, expect, it, vi } from 'vitest';
import { InMemoryRateLimitRepository } from '@/infrastructure/repositories/rate-limiter';

// Saat penyedia SMS gagal, Supabase Auth membalas pesan berbahasa Inggris yang memuat ID akun penyedia.
// Warga harus melihat pesan Indonesia tanpa detail internal (temuan uji sistem 2026-12-19).
const PROVIDER_MESSAGE =
  'Error sending confirmation OTP to provider: auth account AC00000000000000000000000000000000 does not exist';

vi.mock('@/infrastructure/supabase/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/infrastructure/supabase/client')>()),
  createSupabaseServerClient: async () => ({
    auth: {
      signInWithOtp: async () => ({ data: { user: null, session: null }, error: { message: PROVIDER_MESSAGE } }),
    },
  }),
}));

vi.mock('@/app/api/_lib/http', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/api/_lib/http')>()),
  createServerDeps: () => ({ rateLimiter: new InMemoryRateLimitRepository() }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/auth/otp/request saat penyedia SMS gagal', () => {
  it('mengembalikan pesan Indonesia tanpa detail penyedia, dan pesan asli hanya masuk log server', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { POST } = await import('@/app/api/auth/otp/request/route');
    const res = await POST(
      new Request('http://localhost/api/auth/otp/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: '081100000011' }),
      }),
    );
    const body = (await res.json()) as { error: { code: string; message: string } };
    expect(res.status).toBe(400);
    expect(body.error.code).toBe('OTP_SEND_FAILED');
    expect(body.error.message).toMatch(/Kode OTP tidak dapat dikirim/);
    expect(JSON.stringify(body)).not.toMatch(/provider|AC0000|Twilio/i);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('otp_send_failed'));
  });
});
