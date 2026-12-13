import { describe, expect, it, vi } from 'vitest';
import { InMemoryKasusRepository } from '@/infrastructure/repositories/in-memory-kasus-repository';

// Supabase Auth membalas kode salah dengan pesan berbahasa Inggris; warga harus tetap melihat pesan Indonesia
// (temuan uji aplikasi lengkap 2026-12-12).
vi.mock('@/infrastructure/supabase/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/infrastructure/supabase/client')>()),
  createSupabaseServerClient: async () => ({
    auth: {
      verifyOtp: async () => ({ data: { user: null, session: null }, error: { message: 'Token has expired or is invalid' } }),
      signOut: async () => ({ error: null }),
    },
  }),
}));

vi.mock('@/app/api/_lib/http', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/api/_lib/http')>()),
  createServerDeps: () => ({ repo: new InMemoryKasusRepository() }),
}));

describe('POST /api/auth/otp/verify dengan kode salah', () => {
  it('mengembalikan 401 dengan pesan Indonesia, bukan pesan Supabase', async () => {
    const { POST } = await import('@/app/api/auth/otp/verify/route');
    const res = await POST(
      new Request('http://localhost/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ phone: '08110000011', token: '000000', consentAccepted: true }),
      }),
    );
    const body = (await res.json()) as { error: { code: string; message: string } };
    expect(res.status).toBe(401);
    expect(body.error.code).toBe('OTP_VERIFY_FAILED');
    expect(body.error.message).toMatch(/Kode OTP salah/);
    expect(body.error.message).not.toMatch(/Token has expired/);
  });
});
