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
    <main className="px-5 py-8 md:px-12 md:py-10">
      <ReportForm demo={session.status === 'unconfigured'} />
    </main>
  );
}
