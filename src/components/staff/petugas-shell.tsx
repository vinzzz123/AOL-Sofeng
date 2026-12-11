// [P00] Bingkai halaman petugas: header + isi + menu bawah (HP). Dipasang di tiap halaman petugas,
// bukan di layout, supaya halaman koordinator tidak ikut mendapat header petugas.
import type { ReactNode } from 'react';
import { PetugasBottomNav } from '@/components/staff/petugas-bottom-nav';
import { PetugasHeader } from '@/components/staff/petugas-header';

export function PetugasShell({ displayName, children }: { displayName: string; children: ReactNode }) {
  return (
    <>
      <PetugasHeader displayName={displayName} />
      {children}
      <PetugasBottomNav />
    </>
  );
}
