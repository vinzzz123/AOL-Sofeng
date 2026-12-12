import type { ReactNode } from 'react';
import { staffApiSource } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';

export const maxDuration = 60;

export default async function StaffLayout({ children }: { children: ReactNode }) {
  await requireStaff(['petugas', 'koordinator']);
  return (
    <>
      {/* Header dipasang di tiap halaman: petugas lewat PetugasShell, koordinator lewat KoordBar (tanpa navbar). */}
      {staffApiSource() === 'contoh' && (
        <p role="status" className="bg-progress-soft px-5 py-2 text-center text-sm text-progress-ink">
          Data contoh: API staf belum tersedia, perubahan hanya tersimpan sementara di server pengembangan.
        </p>
      )}
      {children}
    </>
  );
}
