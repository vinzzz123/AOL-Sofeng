import type { Metadata } from 'next';
import { LoginPanel } from '@/components/auth/login-panel';
import { safeNext } from '@/lib/redirect';

export const metadata: Metadata = { title: 'Kode OTP - LaporRW' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

// [W03] Lihat docs/peta-desain-warga.md
/** Masuk: Kode OTP. */
export default async function MasukOtpPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  return (
    <main className="mx-auto w-full max-w-[560px] px-5 py-10 md:py-14">
      <LoginPanel next={safeNext(first(params.lanjut), '/laporan')} initialTab="warga" step="otp" />
    </main>
  );
}
