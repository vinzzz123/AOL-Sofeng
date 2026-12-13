# LaporRW (Project AOL)

Aplikasi pelaporan, verifikasi lapangan, penilaian teknis, dan pemantauan perbaikan kerusakan fasilitas lingkungan RT/RW.

## Cakupan Saat Ini (Tahap 1 - Fondasi Backend & Kontrak Day 1)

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
- Fitur Could siap dipakai bila review Hari 4 menyetujui: saran jadwal (FR-64) dan ringkasan titik rawan (FR-63).
- Panduan integrasi: [`docs/integrasi-ai.md`](docs/integrasi-ai.md). Pengujian: [`docs/rencana-pengujian.md`](docs/rencana-pengujian.md), [`docs/laporan-pengujian.md`](docs/laporan-pengujian.md), [`docs/register-risiko.md`](docs/register-risiko.md). Bab laporan: [`docs/laporan/`](docs/laporan/).
- Set akurasi AI (memanggil Claude sungguhan, berbayar): `npm run eval`, lihat [`evals/README.md`](evals/README.md).

## Menjalankan Secara Lokal

### Opsi A: Supabase Lokal (Docker Desktop)

1. Pastikan Docker Desktop menyala, lalu jalankan Supabase lokal (konfigurasi di `supabase/config.toml` sudah menautkan 6 migrasi, `supabase/seed.sql`, serta nomor OTP uji coba):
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
