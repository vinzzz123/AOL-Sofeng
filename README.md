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

1. Salin `.env.example` menjadi `.env.local` lalu isi kredensial proyek Supabase Anda.
2. Jalankan migrasi SQL di `supabase/migrations/` secara berurutan pada database Supabase/Postgres Anda, lalu jalankan `supabase/seed.sql` untuk data simulasi.
3. Aktifkan Test Phone Numbers di Supabase Auth jika memakai nomor uji coba demo.
4. Instal dependensi dan jalankan pengecekan:

```bash
npm install
npm run lint
npm run typecheck
npm test
npm run build
```
