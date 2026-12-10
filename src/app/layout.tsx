import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'LaporRW - Pelaporan Kerusakan Lingkungan RT/RW',
  description: 'Saluran pelaporan, verifikasi, penjadwalan, dan pemantauan perbaikan fasilitas lingkungan RW.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
