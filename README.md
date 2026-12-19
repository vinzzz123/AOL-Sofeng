# LaporRW (Project AOL)

Aplikasi pelaporan, verifikasi lapangan, penilaian teknis, dan pemantauan perbaikan kerusakan fasilitas lingkungan RT/RW.

- **Aplikasi langsung:** https://aol-sofeng.vercel.app/ (Vercel, database Supabase hosting, data contoh sintetis)
- **Rilis:** rilis terbaru di tab Releases
- **Region server:** fungsi Vercel berjalan di Sydney (`syd1`, diatur di `vercel.json`), satu region dengan database Supabase (AWS ap-southeast-2), agar setiap kueri tidak menyeberang ke Amerika Serikat
- **Mata kuliah:** COMP6100001 Software Engineering, Project AOL

## Fitur

| Peran | Yang bisa dilakukan |
| --- | --- |
| Publik (tanpa login) | Melihat daftar, peta, dan detail kasus beserta riwayat statusnya; nama pelapor disamarkan menjadi "Warga" |
| Warga (login OTP nomor HP) | Melaporkan kerusakan dengan foto/video dan lokasi di peta, melihat "Laporan Saya" |
| Petugas | Verifikasi di lokasi (cek jarak GPS), penilaian teknis (durasi, biaya, bahan), mengerjakan perbaikan sampai selesai |
| Koordinator | Antrean berprioritas, penugasan petugas, jadwal dan kalender per petugas, koreksi hasil AI dengan alasan |

Alur status: DILAPORKAN → MENUNGGU_VERIFIKASI → TERVERIFIKASI / DITOLAK → DALAM_PENILAIAN → DIJADWALKAN → DIKERJAKAN → SELESAI. Setiap perpindahan tercatat di riwayat (`status_events`).

## Tim

| Anggota | GitHub | Peran |
| --- | --- | --- |
| Afif | AfifBelva | Frontend |
| Yoseffino | Yoseffinoo | Database dan backend |
| Vincent | vinzzz123 | AI dan pengujian |

## Dokumentasi

- Arsitektur, UML, dan ERD: [`docs/laporan/arsitektur-dan-uml.md`](docs/laporan/arsitektur-dan-uml.md)
- Rencana pengujian (dengan matriks keterlacakan): [`docs/rencana-pengujian.md`](docs/rencana-pengujian.md); laporan pengujian (cacat, regresi, UAT): [`docs/laporan-pengujian.md`](docs/laporan-pengujian.md)
- Register risiko: [`docs/register-risiko.md`](docs/register-risiko.md); risiko, keamanan, dan etika: [`docs/laporan/risiko-keamanan-etika.md`](docs/laporan/risiko-keamanan-etika.md)
- Kontrak API: [`docs/api-contracts.md`](docs/api-contracts.md)

## Lisensi

Kode LaporRW berlisensi [MIT](LICENSE). Pustaka, layanan, dan data pihak ketiga: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Fondasi Backend (Tahap 1)

- Kontrak domain & konfigurasi (`src/domain/`, `src/config/constants.ts`)
- Spesifikasi & mock API paralel frontend (`docs/api-contracts.md`, `mocks/api/*.json`)
- Migrasi Postgres + PostGIS + RLS per peran + Storage policies (`supabase/migrations/`)
- Data simulasi demo (`supabase/seed.sql`, ditandai sebagai contoh)
- Repository Supabase & In-Memory + AI entry point hooks (`src/infrastructure/`)
- API route autentikasi Warga (Phone OTP) & Staff, signed upload + validasi server, laporan warga, serta read endpoint publik (`src/app/api/`)
- CI GitHub Actions (`lint`, `typecheck`, `test`, `build`)

## Modul AI (Vincent)

- Claude Opus 5.5 hanya dari server: skor urgensi (FR-60) dan pemeriksaan duplikat (FR-61) setelah laporan tersimpan, dengan fallback kode di setiap jalur dan batas biaya harian (FR-66, NFR-07). Tanpa `ANTHROPIC_API_KEY`, aplikasi memakai skor dan aturan kode.
- Koreksi koordinator atas hasil AI dengan log (`/api/staff/kasus/[id]/prioritas|gabungkan|bukan-duplikat|pisahkan|koreksi`, FR-44, FR-65).
- Fitur Could (saran jadwal FR-64 dan ringkasan titik rawan FR-62/FR-63) dibatalkan pada review Hari 4 dan kodenya dihapus pada 19 Desember 2026 (PR penghapusan fitur Could); riwayatnya tetap ada di Git.
- Panduan integrasi: [`docs/integrasi-ai.md`](docs/integrasi-ai.md). Pengujian: [`docs/rencana-pengujian.md`](docs/rencana-pengujian.md), [`docs/laporan-pengujian.md`](docs/laporan-pengujian.md), [`docs/register-risiko.md`](docs/register-risiko.md). Bab laporan: [`docs/laporan/`](docs/laporan/).
- Set akurasi AI (memanggil Claude sungguhan, berbayar): `npm run eval`, lihat [`evals/README.md`](evals/README.md).

## Menjalankan Secara Lokal

### Opsi A: Supabase Lokal (Docker Desktop)

1. Pastikan Docker Desktop menyala, lalu jalankan Supabase lokal (konfigurasi di `supabase/config.toml` sudah menautkan semua migrasi, `supabase/seed.sql`, serta nomor OTP uji coba):
   ```bash
   npx supabase start
   ```
2. Salin `.env.example` menjadi `.env.local`, isi nilai URL/key dari output `npx supabase status -o env` (atau pakai nilai proyek Supabase Cloud bila memakai Opsi B), dan isi `UPLOAD_SIGNING_SECRET` acak minimal 32 karakter.
3. Verifikasi koneksi database, PostGIS, RLS, dan Storage:
   ```bash
   npm run db:check
   ```

### Opsi B: Menyambungkan ke Supabase Cloud Hosting

1. Isi `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` pada `.env.local` (jangan pernah commit `.env.local` ke Git) dari **Project Settings -> API** di dashboard Supabase.
2. Tautkan CLI dan dorong migrasi (lalu jalankan `supabase/seed.sql` sekali saja pada database kosong, dan aktifkan Test Phone Numbers `628110000011=123456`, `628110000012=123456`, `628110000013=123456` di Authentication -> Providers -> Phone):
   ```bash
   npx supabase login
   npx supabase link --project-ref <PROJECT_REF>
   npx supabase db push
   npm run db:check
   ```

### Merekam Video Demo

Langkah, akun demo, dan urutan adegan untuk ketiga peran: [`docs/panduan-video-demo.md`](docs/panduan-video-demo.md).

### Instalasi dan Pengecekan Kode

```bash
npm install
npm run lint
npm run typecheck
npm test
npm run build
```
