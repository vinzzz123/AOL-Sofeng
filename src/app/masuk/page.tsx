// [W02] Lihat docs/peta-desain-warga.md
import type { Metadata } from 'next';
import { LoginPanel } from '@/components/auth/login-panel';
import { safeNext } from '@/lib/redirect';

export const metadata: Metadata = { title: 'Masuk - LaporRW' };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function MasukPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  return (
    <main className="mx-auto w-full max-w-[560px] px-5 py-10 md:py-14">
      <LoginPanel next={safeNext(first(params.lanjut), '/laporan')} initialTab={first(params.tab) === 'staf' ? 'staf' : 'warga'} />
    </main>
  );
}
