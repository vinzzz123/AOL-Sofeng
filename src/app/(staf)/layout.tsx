import type { ReactNode } from 'react';
import { STAFF_API_SOURCE } from '@/lib/staff/api';
import { requireStaff } from '@/lib/staff/session';

export default async function StaffLayout({ children }: { children: ReactNode }) {
  await requireStaff(['petugas', 'koordinator']);
  return (
    <>
      {/* Header dipasang di tiap halaman: petugas lewat PetugasShell, koordinator lewat KoordBar (tanpa navbar). */}
      {STAFF_API_SOURCE === 'contoh' && (
        <p role="status" className="bg-progress-soft px-5 py-2 text-center text-sm text-progress-ink">
          Data contoh: API staf belum tersedia, perubahan hanya tersimpan sementara di server pengembangan.
        </p>
      )}
      {children}
    </>
  );
}
