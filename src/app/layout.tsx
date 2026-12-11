import type { Metadata } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { SiteHeader } from '@/components/site-header';
import { getHeaderAccount } from '@/lib/session';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', weight: ['400', '500', '600', '700'] });
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-jakarta', weight: ['400', '500', '600', '700', '800'] });

export const metadata: Metadata = {
  title: 'LaporRW - Pelaporan Kerusakan Lingkungan RT/RW',
  description: 'Saluran pelaporan, verifikasi, penjadwalan, dan pemantauan perbaikan fasilitas lingkungan RW.',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const account = await getHeaderAccount();
  return (
    <html lang="id" className={`${inter.variable} ${jakarta.variable}`}>
      <body>
        <SiteHeader account={account} />
        {children}
      </body>
    </html>
  );
}
