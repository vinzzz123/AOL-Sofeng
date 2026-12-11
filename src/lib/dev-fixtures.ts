import type { MyLaporanItem, PublicKasusDetail, PublicKasusSummary, KasusStatus } from '@/domain/types';
import { serviceAreaCenter } from '@/lib/geo';

/** Sebaran titik contoh di dalam wilayah layanan agar pin di peta tidak menumpuk. */
const pos = (n: number) => {
  const c = serviceAreaCenter();
  return { lat: c.lat + ((n % 3) - 1) * 0.005, lng: c.lng + (Math.floor(n / 3) - 1) * 0.007 };
};

/** Data contoh untuk pengembangan tampilan saat Supabase belum dikonfigurasi. Bukan data nyata. */
export const DEV_KASUS: PublicKasusSummary[] = [
  { id: 'KS-0019', damageType: 'pohon_tumbang', ...pos(0), addressHint: 'Jl. Kenanga RW 03 (Contoh)', status: 'DILAPORKAN', priorityScore: 91, priorityLabel: 'P1', priorityReason: 'Pohon menutup jalan dan dekat kabel', severity: 4, distinctReporters: 3, rejectedReason: null, createdAt: '2026-12-11T08:30:00.000Z', updatedAt: '2026-12-11T08:30:00.000Z' },
  { id: 'KS-0017', damageType: 'lampu_mati', ...pos(1), addressHint: 'Jl. Pasar Baru RW 05 (Contoh)', status: 'DIKERJAKAN', priorityScore: 46, priorityLabel: 'P3', priorityReason: 'Gelap saat malam di area pasar', severity: 2, distinctReporters: 4, rejectedReason: null, createdAt: '2026-12-08T07:00:00.000Z', updatedAt: '2026-12-08T07:00:00.000Z' },
  { id: 'KS-0012', damageType: 'jalan_rusak', ...pos(2), addressHint: 'Jl. Melati Raya RW 02 (Contoh)', status: 'DIJADWALKAN', priorityScore: 68, priorityLabel: 'P2', priorityReason: 'Lubang dekat sekolah, banyak pelapor', severity: 3, distinctReporters: 7, rejectedReason: null, createdAt: '2026-12-05T08:12:00.000Z', updatedAt: '2026-12-05T08:12:00.000Z' },
  { id: 'KS-0023', damageType: 'lampu_mati', ...pos(3), addressHint: 'Gang 4 RW 01 (Contoh)', status: 'MENUNGGU_VERIFIKASI', priorityScore: 44, priorityLabel: 'P3', priorityReason: 'Lampu mati di gang sempit', severity: null, distinctReporters: 2, rejectedReason: null, createdAt: '2026-12-09T19:20:00.000Z', updatedAt: '2026-12-09T19:20:00.000Z' },
  { id: 'KS-0008', damageType: 'saluran_tersumbat', ...pos(4), addressHint: 'Gang Pasar RW 05 (Contoh)', status: 'DALAM_PENILAIAN', priorityScore: 21, priorityLabel: 'P4', priorityReason: 'Genangan kecil saat hujan', severity: 1, distinctReporters: 1, rejectedReason: null, createdAt: '2026-12-02T10:00:00.000Z', updatedAt: '2026-12-02T10:00:00.000Z' },
  { id: 'KS-0005', damageType: 'sampah_menumpuk', ...pos(5), addressHint: 'Jl. Anggrek RW 04 (Contoh)', status: 'SELESAI', priorityScore: 18, priorityLabel: 'P4', priorityReason: 'Sampah menumpuk di tikungan', severity: 1, distinctReporters: 2, rejectedReason: null, createdAt: '2026-11-28T09:00:00.000Z', updatedAt: '2026-11-28T09:00:00.000Z' },
  { id: 'KS-0014', damageType: 'fasilitas_rusak', ...pos(6), addressHint: 'Taman RW 02 (Contoh)', status: 'TERVERIFIKASI', priorityScore: 52, priorityLabel: 'P2', priorityReason: 'Ayunan patah di taman bermain', severity: 3, distinctReporters: 2, rejectedReason: null, createdAt: '2026-12-07T15:00:00.000Z', updatedAt: '2026-12-07T15:00:00.000Z' },
  { id: 'KS-0021', damageType: 'jalan_rusak', ...pos(7), addressHint: 'Jl. Dahlia RW 06 (Contoh)', status: 'DILAPORKAN', priorityScore: 33, priorityLabel: 'P3', priorityReason: 'Aspal retak memanjang', severity: null, distinctReporters: 1, rejectedReason: null, createdAt: '2026-12-10T06:45:00.000Z', updatedAt: '2026-12-10T06:45:00.000Z' },
];

/** Laporan contoh milik warga untuk tampilan Laporan Saya saat Supabase belum dikonfigurasi. */
export const DEV_MY_LAPORAN: MyLaporanItem[] = [
  { laporanId: 'LP-0052', kasusId: 'KS-0023', damageType: 'lampu_mati', description: 'Lampu jalan di gang 4 mati sejak kemarin malam.', lat: -6.2, lng: 106.78, createdAt: '2026-12-11T03:10:00.000Z', kasusStatus: 'MENUNGGU_VERIFIKASI', priorityLabel: 'P3', distinctReporters: 2, wasMerged: false, possibleDuplicateOf: null, evidenceCount: 1 },
  { laporanId: 'LP-0045', kasusId: 'KS-0012', damageType: 'jalan_rusak', description: 'Lubang sedalam 15 cm di depan sekolah.', lat: -6.2, lng: 106.78, createdAt: '2026-12-04T08:12:00.000Z', kasusStatus: 'DIJADWALKAN', priorityLabel: 'P2', distinctReporters: 7, wasMerged: true, possibleDuplicateOf: null, evidenceCount: 2 },
  { laporanId: 'LP-0031', kasusId: 'KS-0008', damageType: 'saluran_tersumbat', description: 'Got dekat pasar tersumbat dan menggenang.', lat: -6.2, lng: 106.78, createdAt: '2026-12-01T10:00:00.000Z', kasusStatus: 'DALAM_PENILAIAN', priorityLabel: 'P4', distinctReporters: 1, wasMerged: false, possibleDuplicateOf: null, evidenceCount: 1 },
  { laporanId: 'LP-0020', kasusId: 'KS-0005', damageType: 'sampah_menumpuk', description: 'Sampah menumpuk di tikungan Jl. Anggrek.', lat: -6.2, lng: 106.78, createdAt: '2026-11-28T09:00:00.000Z', kasusStatus: 'SELESAI', priorityLabel: 'P4', distinctReporters: 2, wasMerged: true, possibleDuplicateOf: null, evidenceCount: 1 },
];

const PATH: KasusStatus[] = ['DILAPORKAN', 'MENUNGGU_VERIFIKASI', 'TERVERIFIKASI', 'DALAM_PENILAIAN', 'DIJADWALKAN', 'DIKERJAKAN', 'SELESAI'];

/** Detail contoh yang konsisten dengan status kasus; hanya untuk pengembangan tampilan. */
export function buildDevDetail(id: string): PublicKasusDetail | null {
  const k = DEV_KASUS.find((x) => x.id === id);
  if (!k) return null;
  const rejected = k.status === 'DITOLAK';
  const upTo = rejected ? 1 : Math.max(0, PATH.indexOf(k.status));
  const day = 24 * 3600 * 1000;
  const t0 = new Date(k.createdAt).getTime();
  const at = (i: number) => new Date(t0 + i * 0.6 * day).toISOString();
  const roleFor = (s: KasusStatus) => (s === 'DILAPORKAN' ? 'warga' : s === 'MENUNGGU_VERIFIKASI' || s === 'DALAM_PENILAIAN' || s === 'DIJADWALKAN' ? 'koordinator' : 'petugas');
  const events = PATH.slice(0, upTo + 1).map((s, i) => ({ id: `ev-${id}-${i}`, fromStatus: i === 0 ? null : PATH[i - 1] ?? null, toStatus: s, actorRole: roleFor(s) as 'warga' | 'petugas' | 'koordinator', note: null, createdAt: at(i) }));
  return {
    ...k,
    reports: Array.from({ length: Math.min(k.distinctReporters, 3) }, (_, i) => ({ id: `LP-${String(40 + i).padStart(4, '0')}`, reporterName: i === 1 ? 'Budi Santoso' : 'Warga', damageType: k.damageType, description: i === 0 ? k.priorityReason ?? 'Kerusakan dilaporkan warga.' : 'Kondisi makin memburuk setelah hujan.', createdAt: at(i) })),
    evidence: [],
    timeline: rejected ? [events[0]!, { id: `ev-${id}-x`, fromStatus: 'DILAPORKAN', toStatus: 'DITOLAK', actorRole: 'petugas', note: k.rejectedReason ?? 'Tidak ditemukan kerusakan di lokasi', createdAt: at(1) }] : events,
    verificationSummary: upTo >= 2 ? { severity: (k.severity ?? 2) as 1 | 2 | 3 | 4, estimatedDurationHours: 6, isValid: true, rejectedReason: null, notes: 'Kondisi sesuai laporan warga.', verifiedAt: at(2) } : null,
    assessmentSummary: upTo >= 4 ? { estimatedDurationHours: 6, materialsNeeded: 'Aspal dingin 8 sak, alat pemadat', crewSizeNeeded: 2, notes: null, assessedAt: at(3) } : null,
    scheduleSummary: upTo >= 4 ? { scheduledStart: at(4), scheduledEnd: new Date(new Date(at(4)).getTime() + 6 * 3600 * 1000).toISOString(), createdAt: at(4) } : null,
  };
}
