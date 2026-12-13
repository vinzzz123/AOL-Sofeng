# Panduan Merekam Video Demo

Panduan untuk merekam video presentasi LaporRW (sekitar 6-8 menit) dengan tiga peran: Warga (pelapor), Koordinator (atasan), dan Petugas (pekerja lapangan). Aplikasi berjalan di laptop masing-masing (`npm run dev`) dan memakai database Supabase hosted milik tim.

## 1. Persiapan (sekali saja)

1. Tarik kode terbaru: `git pull` di cabang `main`, lalu `npm install`.
2. Salin `.env.example` menjadi `.env.local`, lalu isi:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: minta ke Yoseffino atau Vincent **lewat chat pribadi**. Jangan pernah commit `.env.local` atau mengirim kunci di grup atau issue GitHub.
   - `UPLOAD_SIGNING_SECRET`: string acak minimal 32 karakter.
   - `ANTHROPIC_API_KEY`: tanpa kunci ini aplikasi tetap jalan, tetapi skor urgensi dan cek duplikat memakai aturan kode, bukan AI. Untuk adegan AI, minta kunci ke Vincent atau rekam adegan AI di laptop Vincent.
   - `AI_DAILY_BUDGET_USD=1`: satu panggilan AI sekitar 0,01-0,015 USD.
3. Cek koneksi: `npm run db:check` harus berakhir dengan "Seluruh pemeriksaan ... lulus".
4. Jalankan `npm run dev`, buka http://localhost:3000.
5. Siapkan 2 foto asli jalan rusak di laptop (foto kedua boleh lubang yang sama dari sudut lain).

## 2. Akun demo

Tidak ada SMS sungguhan: nomor uji coba selalu memakai kode OTP `123456`.

| Peran | Login | Sandi / OTP |
|---|---|---|
| Warga (laporan utama) | `0811 0000 011` | OTP `123456` |
| Warga kedua (untuk duplikat) | `0811 0000 012` | OTP `123456` |
| Koordinator | `koordinator.demo@laporrw.local` | sandi demo di `supabase/seed.sql` |
| Petugas Lapangan 1 | `petugas1.demo@laporrw.local` | sandi demo di `supabase/seed.sql` |
| Petugas Lapangan 2 | `petugas2.demo@laporrw.local` | sandi demo di `supabase/seed.sql` |

Jika OTP `123456` ditolak, nomor uji coba belum diaktifkan di Supabase (Authentication -> Providers -> Phone). Hubungi Yoseffino.

Gunakan tiga jendela browser agar ketiga peran tetap login berdampingan: jendela biasa (Warga), Incognito (Koordinator), dan profil Chrome kedua (Petugas).

## 3. Adegan

1. **Publik (45 dtk):** beranda, Semua Laporan (cari ID kasus, filter P1), Peta, satu kasus selesai beserta riwayatnya. Tunjukkan bahwa nomor HP dan nama pelapor tidak tampil.
2. **Warga melapor (1,5 mnt):** login OTP, Buat Laporan, tambah foto, ketuk peta di dalam kotak putus-putus, pilih "Jalan rusak/berlubang", isi deskripsi, Kirim. Tunjukkan ID LP- dan KS- serta halaman "Laporan Saya" (kuota 5 per hari).
3. **Urgensi AI (30 dtk):** di jendela Koordinator, muat ulang Antrian setelah sekitar 5 detik: kasus baru punya skor AI dan alasan berbahasa Indonesia.
4. **Duplikat (opsional, 1 mnt):** Warga kedua melapor di titik yang sama dengan foto kedua. AI akan menggabungkan (kasus menampilkan 2 pelapor) atau menandai "Kemungkinan duplikat"; keduanya perilaku yang benar.
5. **Koordinator (1,5 mnt):** buka kasus (Lihat dan koreksi): saran AI, laporan, foto, riwayat. Ubah prioritas dengan alasan (muncul "Prioritas manual"). Tugaskan verifikasi ke Petugas Lapangan 1.
6. **Petugas verifikasi (1,5 mnt):** Tugas Saya, Mulai verifikasi, Cek lokasi saya (izinkan lokasi di Chrome), foto kedatangan, tingkat kerusakan, durasi, Terverifikasi. AI menilai ulang prioritas setelahnya. Bila lokasi laptop jauh dari titik laporan, sistem menandai "GPS jauh": jelaskan bahwa ini pemeriksaan anti-laporan palsu.
7. **Penilaian dan jadwal (1,5 mnt):** Koordinator menugaskan penilaian; Petugas mengisi durasi, biaya (hanya untuk staf), material, jumlah kru 2; Koordinator membuka Kalender, memilih hari kerja, jam mulai (hanya jam yang muat yang ditawarkan) dan dua petugas. Opsional: tunjukkan jadwal bentrok yang ditolak.
8. **Perbaikan (1 mnt):** Petugas: Buka perbaikan, Mulai, lalu Selesai dengan foto sesudah dan catatan.
9. **Kembali ke publik (30 dtk):** halaman kasus menampilkan Selesai dengan riwayat lengkap serta foto sebelum dan sesudah.

## 4. Jangan dijanjikan dalam demo

- Tombol "Gabungkan" dan "Bukan duplikat" (baru berupa API).
- Layar saran jadwal dan titik rawan (baru berupa logika, menunggu keputusan tim).
- AI membaca video, dan notifikasi perubahan status.
- Alamat web publik: aplikasi belum di-deploy, demo berjalan di localhost.

## 5. Catatan

- Data demo masuk ke database hosted bersama, jadi laporan yang dibuat saat latihan akan terlihat oleh anggota lain. Beri deskripsi yang jelas bahwa itu data demo.
- "Gunakan lokasi saya" saat melapor hanya berhasil bila laptop berada di area layanan demo (sekitar Kemanggisan); selain itu ketuk peta.
- Jangan tampilkan `.env.local` atau terminal berisi kunci di layar.
