// [W07] Lihat docs/peta-desain-warga.md
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ReportForm } from '@/components/report/report-form';
import { getSessionState } from '@/lib/session';

export const metadata: Metadata = { title: 'Buat Laporan - LaporRW' };
export const dynamic = 'force-dynamic';

export default async function BuatLaporanPage() {
  const session = await getSessionState();
  if (session.status === 'anonymous') redirect('/masuk?lanjut=/lapor/baru');
  return (
    <main className="px-4 py-6 md:px-6 md:py-10">
      <ReportForm demo={session.status === 'unconfigured'} />
    </main>
  );
}
