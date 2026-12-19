# Atribusi Pihak Ketiga

LaporRW memakai pustaka, layanan, dan data pihak ketiga berikut. Kode LaporRW sendiri berlisensi MIT (lihat [LICENSE](LICENSE)). Versi di bawah adalah versi yang terpasang dari `package-lock.json` pada rilis `v1.0.0`; lisensi lengkap tiap paket ada di folder paketnya di `node_modules/`.

## Pustaka utama (runtime)

| Paket | Versi | Lisensi | Dipakai untuk |
| --- | --- | --- | --- |
| next | 16.5.1 | MIT | Framework web (App Router, route API) |
| react, react-dom | 19.3.1 | MIT | Antarmuka |
| @supabase/supabase-js | 2.120.0 | MIT | Klien database, Auth, Storage |
| @supabase/ssr | 0.12.7 | MIT | Sesi Supabase di server |
| @anthropic-ai/sdk | 1.20.0 | Apache-2.0 | Panggilan Claude dari server |
| leaflet | 1.9.4 | BSD-2-Clause | Peta |
| react-leaflet | 5.0.0 | Hippocratic License 2.1 | Komponen peta React. Lisensi ini bukan lisensi open source OSI: lisensi ini melarang pemakaian yang melanggar hak asasi manusia. Pemakaian LaporRW (pelaporan kerusakan fasilitas publik) memenuhi syaratnya. |
| tailwindcss | 4.3.5 | MIT | Gaya tampilan |
| react-hook-form | 7.93.0 | MIT | Formulir |
| @hookform/resolvers | 7.0.13 | MIT | Validasi formulir dengan Zod |
| zod | 4.6.7 | MIT | Validasi input di browser dan server |
| lucide-react | 1.90.0 | ISC | Ikon |
| class-variance-authority | 0.7.1 | Apache-2.0 | Varian komponen |
| clsx, tailwind-merge | 2.1.1, 3.7.3 | MIT | Penggabungan kelas CSS |

Komponen antarmuka di `src/components/ui/` dibuat dengan pola shadcn/ui (gaya "new-york", MIT).

## Alat pengembangan

| Paket | Lisensi |
| --- | --- |
| vitest | MIT |
| typescript | Apache-2.0 |
| eslint, eslint-config-next | MIT |

## Layanan dan data

- **Peta dasar:** © kontributor [OpenStreetMap](https://www.openstreetmap.org/copyright), data berlisensi ODbL. Atribusi tampil di setiap peta aplikasi. Ubin diambil dari `tile.openstreetmap.org` sesuai kebijakan penggunaan ubin OSM; pemakaian skala besar perlu penyedia ubin sendiri.
- **Supabase** (database Postgres + PostGIS, Auth, Storage) dan **Vercel** (hosting) dipakai sebagai layanan, tanpa kode mereka di repositori ini.
- **Claude (Anthropic)** dipakai sebagai layanan AI lewat API untuk skor urgensi dan pemeriksaan duplikat.

## Data

Semua data di `supabase/seed.sql` dan `mocks/` adalah **data sintetis** (contoh buatan tim), bukan data warga sungguhan. Nomor telepon uji `62811000001x` adalah nomor uji Supabase tanpa SMS.

## Bantuan AI dalam pengembangan

Sebagian kode dan dokumen ditulis dengan bantuan Claude Code (Anthropic). Rincian bagian, prompt, dan verifikasinya ada di formulir deklarasi penggunaan AI dan portofolio proyek.
