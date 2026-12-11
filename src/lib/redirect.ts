import type { UserRole } from '@/domain/types';

/** Hanya izinkan tujuan di dalam situs ini agar parameter `lanjut` tidak bisa dipakai untuk pengalihan ke situs lain. */
export function safeNext(raw: string | null | undefined, fallback = '/'): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return fallback;
  return raw;
}

/** Halaman pertama setelah login: warga ke Semua Laporan, staf ke berandanya masing-masing. */
const ROLE_HOME: Record<UserRole, string> = {
  warga: '/laporan',
  petugas: '/petugas',
  koordinator: '/koordinator',
};

export const roleHome = (role: UserRole): string => ROLE_HOME[role];
