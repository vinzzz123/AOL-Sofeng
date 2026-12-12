# Kebutuhan frontend dari backend

Dokumen ini dibuat oleh sisi frontend (Afif). Layar yang tercantum sudah jadi dan sementara memakai data tiruan
(`src/lib/staff/mock-store.ts`) atau data contoh (`src/lib/dev-fixtures.ts`). Saat endpoint di bawah ini ada,
cukup ganti implementasi `staffApi` di `src/lib/staff/api.ts` dan beri tahu frontend.

**Status 2026-12-12 (branch `fix/uji-browser`):** semua layar staf (bagian 3 dan 4) sudah memakai data nyata
lewat `getStaffApi()` di `src/lib/staff/api.ts` begitu Supabase dikonfigurasi; data tiruan hanya untuk pratinjau
tanpa database. Implementasinya `src/lib/staff/supabase-staff-api.ts` (server action, bukan route HTTP baru).
Penugasan verifikasi dan penilaian kini satu petugas (skema menyimpan satu petugas); tim 1-2 petugas dipilih saat
menjadwalkan. `POST /api/auth/logout` sudah ada.

## 1. API publik yang perlu ditambah

| Kebutuhan | Usulan | Dipakai di |
| --- | --- | --- |
| Urutan terbaru | `GET /api/kasus?sort=recent` (default saat ini: skor prioritas) | Semua Laporan |
| Cari ID laporan (LP-) dan kasus (KS-) | `GET /api/kasus?q=LP-0045` | Semua Laporan |
| Foto kecil di kartu | Tambah `thumbnailUrl: string \| null` di `PublicKasusSummary` (hanya foto yang tidak disembunyikan koordinator) | Kartu kasus |
| Nomor HP disamarkan untuk navbar | `GET /api/me` mengembalikan `{ role, displayName, phoneMasked }` | Navbar akun |
| Keluar | `POST /api/auth/logout` (sudah ada, 2026-12-12) | Navbar akun dan staf |

## 2. Frame video untuk AI

Browser sudah bisa mengambil satu frame JPEG dari video yang diunggah warga (`readVideoMeta` di `src/lib/media.ts`).

**Diputuskan Vincent (2026-12-11): frame dikirim sebagai foto biasa.** Saat warga memilih video dan masih ada slot kosong
dari 3 lampiran, form menambahkan frame JPEG itu otomatis sebagai foto lewat alur unggah biasa (`stage: "laporan"`).
Tidak ada perubahan API. AI membaca semua foto laporan dan tidak pernah membaca video. Bila 3 slot sudah penuh video,
AI menilai dari teks saja dan bagian bahayanya memakai bobot per jenis kerusakan. Frame ikut tampil publik sebagai bukti
(isinya sama dengan video yang sudah publik, dan tanpa EXIF karena dikodekan ulang sebagai JPEG).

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
| `POST /api/staff/kasus/{id}/jadwal` | `start` (ISO), `workerIds[]` | Server memeriksa ulang aturan FR-43. Aturan murninya sudah dipindah ke `src/domain/schedule.ts` (`validateSlot`); `src/lib/staff/schedule.ts` tetap mengekspor fungsi yang sama |
| `POST /api/staff/kasus/{id}/prioritas` | `label` P1-P4, `reason` | **Sudah ada** (lihat `docs/api-contracts.md` bagian 4). Menandai prioritas manual; AI tidak menimpa (FR-65) |
| `POST /api/staff/kasus/{id}/status` | `to`, `reason` | Memakai `canOverrideStatus` |
| `POST /api/staff/kasus/{id}/pisahkan` | `laporanId`, `reason` | **Sudah ada.** Membuat kasus baru untuk laporan itu; mengembalikan `newKasusId` |
| `POST /api/staff/kasus/{id}/gabungkan` | `targetKasusId?`, `reason` | **Sudah ada.** Tombol "Gabungkan" di badge "Kemungkinan duplikat dari KS-..."; tanpa `targetKasusId` memakai saran AI |
| `POST /api/staff/kasus/{id}/bukan-duplikat` | `reason` | **Sudah ada.** Tombol "Bukan duplikat" di badge yang sama |
| `GET /api/staff/kasus/{id}/koreksi` | - | **Sudah ada.** Riwayat koreksi AI untuk `CoordinatorKasus.history` |
| `POST /api/staff/kasus/{id}/foto/{evidenceId}/sembunyikan` | `hidden` boolean | Foto yang disembunyikan tidak muncul di API publik |

## 5. Pengembangan lokal

- `DEV_BYPASS_AUTH=true` di `.env.local` melewati login untuk melihat tampilan (tidak aktif di production).
- `DEV_ROLE=koordinator` memilih peran contoh untuk halaman yang mengizinkan dua peran; defaultnya petugas.
