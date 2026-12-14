import { describe, expect, it } from 'vitest';
import { SupabaseKasusRepository } from '@/infrastructure/repositories/supabase-kasus-repository';

/** Klien Supabase tiruan: tiap tabel mengembalikan baris yang sudah ditentukan. */
function fakeClient(tables: Record<string, unknown[]>) {
  return {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        in: () => query,
        order: () => query,
        then: (resolve: (v: unknown) => unknown) => resolve({ data: tables[table] ?? [], error: null }),
      };
      return query;
    },
    storage: { from: () => ({ createSignedUrls: async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `https://foto/${path}`, error: null })), error: null }) }) },
  };
}

describe('foto di Laporan Saya', () => {
  it('memakai foto pertama yang tidak disembunyikan, bukan video', async () => {
    const laporan = (id: string) => ({ id, kasus_id: 'KS-1', damage_type: 'jalan_rusak', description: 'x', lat: 0, lng: 0, merged_from_kasus_id: null, created_at: '2026-12-10T00:00:00Z' });
    const bukti = (laporan_id: string, media_kind: string, storage_path: string, hidden_by_boss = false) => ({ laporan_id, media_kind, storage_path, hidden_by_boss });
    const client = fakeClient({
      laporan: [laporan('LP-1'), laporan('LP-2')],
      kasus: [{ id: 'KS-1', status: 'DITOLAK', priority_label: 'P3', distinct_reporters: 1, possible_duplicate_of: null }],
      bukti: [bukti('LP-1', 'video', 'v.mp4'), bukti('LP-1', 'photo', 'a.jpg'), bukti('LP-2', 'photo', 'rahasia.jpg', true)],
    });
    const items = await new SupabaseKasusRepository(client as never).listLaporanByReporter('u1');
    expect(items.map((i) => [i.laporanId, i.thumbnailUrl, i.evidenceCount])).toEqual([
      ['LP-1', 'https://foto/a.jpg', 2],
      ['LP-2', null, 1],
    ]);
  });
});
