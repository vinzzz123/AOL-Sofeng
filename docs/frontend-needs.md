# Kebutuhan frontend dari backend

Dokumen ini dibuat oleh sisi frontend (Afif). Layar yang tercantum sudah jadi dan sementara memakai data tiruan
(`src/lib/staff/mock-store.ts`) atau data contoh (`src/lib/dev-fixtures.ts`). Saat endpoint di bawah ini ada,
cukup ganti implementasi `staffApi` di `src/lib/staff/api.ts` dan beri tahu frontend.

## 1. API publik yang perlu ditambah

| Kebutuhan | Usulan | Dipakai di |
| --- | --- | --- |
| Urutan terbaru | `GET /api/kasus?sort=recent` (default saat ini: skor prioritas) | Semua Laporan |
| Cari ID laporan (LP-) dan kasus (KS-) | `GET /api/kasus?q=LP-0045` | Semua Laporan |
| Foto kecil di kartu | Tambah `thumbnailUrl: string \| null` di `PublicKasusSummary` (hanya foto yang tidak disembunyikan koordinator) | Kartu kasus |
| Nomor HP disamarkan untuk navbar | `GET /api/me` mengembalikan `{ role, displayName, phoneMasked }` | Navbar akun |
| Keluar | `POST /api/auth/logout` | Navbar akun dan staf |

## 2. Frame video untuk AI

Browser sudah bisa mengambil satu frame JPEG dari video yang diunggah warga (`readVideoMeta` di `src/lib/media.ts`).
Belum ada tempat untuk mengirimnya. Pilihan: kirim sebagai foto tambahan (memakai satu dari 3 slot) atau kolom khusus
di `POST /api/laporan`. Mohon putuskan bersama Vincent.

## 3. API petugas (layar Tugas Saya, Verifikasi, Penilaian, Perbaikan)

Semua butuh sesi peran `petugas` dan hanya boleh menyentuh tugas yang ditugaskan kepadanya.

| Endpoint usulan | Isi | Catatan |
| --- | --- | --- |
| `GET /api/staff/tugas` | Daftar `StaffTask` (lihat `src/lib/staff/types.ts`) | Sudah difilter: verifikasi saat `MENUNGGU_VERIFIKASI`, penilaian saat `DALAM_PENILAIAN`, perbaikan saat `DIJADWALKAN` atau `DIKERJAKAN` |
| `POST /api/staff/kasus/{id}/verifikasi` | `isValid`, `severity` 1-4, `estimatedDurationHours`, `notes`, `rejectedReason`, `arrivalVerificationToken`, `workerLat`, `workerLng` | Server menghitung jarak (FR-33); lebih dari 100 m hanya memberi tanda, tidak menolak. Foto kedatangan lewat alur unggah dengan `stage: "verifikasi"` |
| `POST /api/staff/kasus/{id}/penilaian` | `estimatedDurationHours`, `estimatedCostRp`, `materialsNeeded`, `crewSizeNeeded` 1-2, `notes` | Status tetap `DALAM_PENILAIAN`; koordinator yang menjadwalkan |
| `POST /api/staff/kasus/{id}/mulai` | kosong | `DIJADWALKAN` -> `DIKERJAKAN`, catat waktu server |
| `POST /api/staff/kasus/{id}/selesai` | `note`, `afterVerificationToken`, `actualDurationHours?`, `actualCostRp?` | `DIKERJAKAN` -> `SELESAI`. Foto lewat unggah `stage: "selesai"` |

Biaya (`estimatedCostRp`, `actualCostRp`) tidak boleh muncul di API publik (FR-24).

## 4. API koordinator (Antrian, Tugaskan, Kalender, Koreksi)

Semua butuh sesi peran `koordinator` dan setiap perubahan dicatat ke audit log (siapa, kapan, alasan).

| Endpoint usulan | Isi | Catatan |
| --- | --- | --- |
| `GET /api/staff/antrian` | `QueueItem[]` (lihat `src/lib/staff/types.ts`) | Kasus yang belum selesai/ditolak, urut prioritas; sertakan `possibleDuplicateOf`, `gpsFlagged`, `priorityManual`, `hasAssessment` |
| `GET /api/staff/kasus/{id}` | `CoordinatorKasus` | Laporan dengan nomor HP disamarkan, daftar foto (dengan status disembunyikan) dan riwayat koreksi |
| `GET /api/staff/petugas` | `WorkerInfo[]` | Nama dan jumlah tugas aktif |
| `POST /api/staff/kasus/{id}/tugaskan` | `workerIds[]`, `note?` | `DILAPORKAN` -> `MENUNGGU_VERIFIKASI` atau `TERVERIFIKASI` -> `DALAM_PENILAIAN`, sesuai status saat ini |
| `GET /api/staff/jadwal/menunggu` | `PendingSchedule[]` | Kasus `DALAM_PENILAIAN` yang penilaiannya sudah ada (durasi, jumlah petugas) |
| `GET /api/staff/jadwal?hari=YYYY-MM-DD` | `ScheduleBlock[]` | Blok per petugas pada hari itu (zona WIB) |
| `POST /api/staff/kasus/{id}/jadwal` | `start` (ISO), `workerIds[]` | Server memeriksa ulang aturan FR-43. Aturan murninya sudah ada dan diuji di `src/lib/staff/schedule.ts` (`validateSlot`); sebaiknya dipindah ke `src/domain/` agar dipakai bersama |
| `POST /api/staff/kasus/{id}/prioritas` | `label` P1-P4, `reason` | Menandai prioritas manual; AI tidak boleh menimpa (FR-65) |
| `POST /api/staff/kasus/{id}/status` | `to`, `reason` | Memakai `canOverrideStatus` |
| `POST /api/staff/kasus/{id}/pisahkan` | `laporanId`, `reason` | Membuat kasus baru untuk laporan itu; mengembalikan `newKasusId` |
| `POST /api/staff/kasus/{id}/foto/{evidenceId}/sembunyikan` | `hidden` boolean | Foto yang disembunyikan tidak muncul di API publik |

## 5. Pengembangan lokal

- `DEV_BYPASS_AUTH=true` di `.env.local` melewati login untuk melihat tampilan (tidak aktif di production).
- `DEV_ROLE=koordinator` memilih peran contoh untuk halaman yang mengizinkan dua peran; defaultnya petugas.
