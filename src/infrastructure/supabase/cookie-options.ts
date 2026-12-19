/**
 * Opsi cookie sesi Supabase yang dipakai saat aplikasi menulis cookie.
 *
 * @supabase/ssr tidak mengisi atribut `secure`, sehingga di situs HTTPS cookie sesi
 * tetap bisa ikut terkirim lewat HTTP biasa (temuan uji keamanan langsung 19 Des, S04).
 * Di production atribut `secure` selalu dipasang; di development tidak, agar login
 * lewat http://localhost tetap jalan.
 */
export type SessionCookieOptions = Record<string, unknown> & { secure?: boolean };

export function withSecureSessionCookie<T extends SessionCookieOptions>(
  options: T | undefined,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): T & { secure?: boolean } {
  const base = (options ?? {}) as T;
  if (nodeEnv !== 'production') return base;
  return { ...base, secure: true };
}
