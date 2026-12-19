import { afterEach, describe, expect, it, vi } from 'vitest';

const setCookie = vi.fn();
let capturedSetAll: ((cookies: { name: string; value: string; options: Record<string, unknown> }[]) => void) | null = null;

vi.mock('next/headers', () => ({
  cookies: async () => ({ getAll: () => [], set: setCookie }),
}));

vi.mock('@supabase/ssr', () => ({
  createServerClient: (_url: string, _key: string, opts: { cookies: { setAll: typeof capturedSetAll } }) => {
    capturedSetAll = opts.cookies.setAll;
    return {};
  },
}));

import { withSecureSessionCookie } from '@/infrastructure/supabase/cookie-options';
import { createSupabaseServerClient } from '@/infrastructure/supabase/client';

const supabaseOptions = { path: '/', sameSite: 'lax', httpOnly: false, maxAge: 400 * 24 * 60 * 60 };

afterEach(() => {
  vi.unstubAllEnvs();
  setCookie.mockReset();
  capturedSetAll = null;
});

describe('withSecureSessionCookie (S04, uji keamanan langsung 19 Des)', () => {
  it('memasang secure di production tanpa mengubah opsi lain', () => {
    expect(withSecureSessionCookie(supabaseOptions, 'production')).toEqual({ ...supabaseOptions, secure: true });
  });

  it('tidak memasang secure di development agar login lewat http://localhost tetap jalan', () => {
    expect(withSecureSessionCookie(supabaseOptions, 'development')).toEqual(supabaseOptions);
  });

  it('tetap aman bila opsi dari pustaka kosong', () => {
    expect(withSecureSessionCookie(undefined, 'production')).toEqual({ secure: true });
  });
});

describe('createSupabaseServerClient menulis cookie sesi', () => {
  it('dengan atribut secure di production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon-key');

    await createSupabaseServerClient();
    capturedSetAll?.([{ name: 'sb-example-auth-token', value: 'v', options: supabaseOptions }]);

    expect(setCookie).toHaveBeenCalledWith('sb-example-auth-token', 'v', { ...supabaseOptions, secure: true });
  });
});
