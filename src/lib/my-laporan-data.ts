import { createServerDeps } from '@/app/api/_lib/http';
import type { MyLaporanItem } from '@/domain/types';

/** Daftar laporan milik warga yang sedang login, lewat repository yang sama dengan GET /api/me/laporan. */
export async function loadMyLaporan(userId: string): Promise<MyLaporanItem[]> {
  const { repo } = createServerDeps();
  return repo.listLaporanByReporter(userId);
}
