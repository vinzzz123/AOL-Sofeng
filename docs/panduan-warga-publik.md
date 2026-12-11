# Panduan kode warga dan publik

Semua halaman yang dilihat tamu dan warga ada di paket ini. Alamat halamannya:

| Bagian | Alamat | Berkas utama |
| --- | --- | --- |
| 1. Fondasi tampilan | semua | `src/app/globals.css`, `src/app/layout.tsx`, `src/components/ui/*`, `src/components/status-badge.tsx`, `src/lib/labels.ts` |
| 2. Navbar dan akun | semua | `src/components/site-header.tsx`, `src/components/account-menu.tsx`, `src/lib/session.ts` |
| 3. Beranda | `/` | `src/app/page.tsx` |
| 4. Semua Laporan | `/laporan` | `src/app/laporan/page.tsx`, `src/components/kasus-card.tsx`, `kasus-filter.tsx`, `pagination.tsx`, `src/components/kasus/view-switch.tsx`, `src/lib/kasus-query.ts`, `kasus-data.ts` |
| 5. Detail Kasus | `/laporan/KS-0012` | `src/app/laporan/[id]/page.tsx`, `src/components/kasus/*`, `src/lib/timeline.ts`, `kasus-detail-data.ts` |
| 6. Peta Kasus | `/peta` | `src/app/peta/page.tsx`, `src/components/map/*` |
| 7. Masuk | `/masuk` | `src/app/masuk/page.tsx`, `src/components/auth/*`, `src/lib/auth-schemas.ts`, `redirect.ts`, `api-client.ts` |
| 8. Buat Laporan | `/lapor/baru` | `src/app/lapor/baru/page.tsx`, `src/components/report/*`, `src/lib/report-schema.ts`, `media.ts`, `upload.ts`, `geo.ts` |
| 9. Laporan Saya | `/laporan-saya` | `src/app/laporan-saya/page.tsx`, `src/components/my-laporan-list.tsx`, `src/lib/my-laporan.ts` |

`src/lib/dev-fixtures.ts` berisi data contoh yang dipakai saat Supabase belum diisi.

## Cara memasang

1. `git checkout main && git pull`, lalu `git checkout -b feat/warga-publik`.
2. Ekstrak zip di folder utama repo (menimpa `src/app/layout.tsx` dan `src/app/page.tsx`).
3. Pasang dependensi:
   ```
   npm i tailwindcss @tailwindcss/postcss postcss clsx tailwind-merge class-variance-authority lucide-react react-hook-form @hookform/resolvers react-leaflet leaflet
   npm i -D @types/leaflet
   ```
4. Di `.env.local` untuk melihat tampilan tanpa login: `DEV_BYPASS_AUTH=true`. Tambahkan `DEV_ACCOUNT=warga` untuk melihat navbar warga yang login (kosongkan untuk tamu). Mulai ulang `npm run dev` setiap mengubah `.env.local`.
5. `npm run typecheck && npm run lint && npm test`, lalu commit dan buka pull request.

## Cara memeriksa per bagian

1. **Fondasi:** halaman tampil dengan font Plus Jakarta Sans dan Inter, warna hijau, tombol dan badge berwarna sesuai status.
2. **Navbar:** tamu melihat Buat Laporan lalu Masuk. Di HP muncul burger. Dengan `DEV_ACCOUNT=warga`, tulisan Laporan Saya dan Semua Laporan ada di tengah, dan tombol akun membuka pilihan Keluar.
3. **Beranda:** judul, penjelasan, tombol Buat Laporan dan Cari Laporan, tautan Lihat peta kasus.
4. **Semua Laporan:** kolom cari lalu filter di bawahnya. Pilih prioritas P1 lalu Terapkan filter; daftar menyempit. Pilihan Daftar | Peta berpindah halaman.
5. **Detail:** buka `/laporan/KS-0012`. Ada laporan warga, timeline, ringkasan penilaian, peta kecil. `/laporan/KS-9999` menampilkan 404.
6. **Peta:** pin berwarna menurut prioritas, klik pin membuka tautan ke detail.
7. **Masuk:** dua tab (Warga, Staf). Nomor HP salah menampilkan galat; persetujuan wajib dicentang.
8. **Buat Laporan:** pilih jenis, taruh pin (ketuk peta), tambah foto, isi deskripsi. Lokasi di luar wilayah ditolak. Dalam mode contoh, kirim tidak benar-benar terkirim.
9. **Laporan Saya:** tabel di desktop, kartu di HP, dengan keterangan gabungan dan sisa jatah laporan.

## Yang masih bergantung pada backend

Lihat `docs/frontend-needs.md` (jika sudah ada di repo) untuk: pencarian `LP-`, urutan terbaru, `thumbnailUrl`, `GET /api/me`, `POST /api/auth/logout`, dan frame video untuk AI.
