# Bab Risiko, Keamanan, dan Etika

Bab laporan AOL (LO3 dan LO5) yang ditulis Vincent. Daftar risiko lengkap ada di [register risiko](../register-risiko.md).

## 1. Risiko

Setiap risiko dinilai dari kemungkinan dan dampaknya (rendah, sedang, tinggi), diberi mitigasi, bukti (uji atau kode), pemilik, dan status. Register ditinjau di setiap sprint review. Risiko terbesar dan penanganannya:

| Risiko | Mengapa besar | Penanganan |
| --- | --- | --- |
| AI salah menilai bahaya (R01) | Urutan perbaikan bisa membahayakan warga | AI hanya mengisi 25% skor; keparahan dari petugas di lokasi berbobot terbesar (40%); koordinator bisa mengubah prioritas dan perubahan itu tidak ditimpa |
| Penautan duplikat yang salah (R02) | Bahaya kedua bisa tersembunyi | Hanya jawaban `same` dengan keyakinan tinggi yang ditautkan otomatis; sisanya ditandai untuk koordinator; laporan selalu bisa dipisahkan |
| Fungsi database belum diuji di Supabase sungguhan (R12) | Kesalahan RLS bisa membuka data | Uji integrasi basis data sebelum v1.0.0 |
| Waktu satu minggu (P01) | Fitur bisa tidak selesai | Must dulu; fitur Could hanya bila review Hari 4 mengizinkan |

## 2. Keamanan

### 2.1 Kontrol umum

| Ancaman | Kontrol | Lokasi |
| --- | --- | --- |
| Akses tanpa hak | Peran dicek di use case **dan** di Row-Level Security; fungsi SQL memeriksa peran pemanggil | `src/application`, `supabase/migrations` |
| Input berbahaya | Validasi Zod di setiap route; format ID (`KS-0000`, `LP-0000`) dicek sebelum masuk kueri | `src/app/api` |
| Unggahan berbahaya | Unggah ke bucket staging dengan URL bertanda tangan; server memeriksa magic bytes, ukuran, durasi video; EXIF foto dihapus; token unggahan tidak bisa dipakai ulang | `src/application/verify-upload.ts` |
| Spam dan laporan palsu | Login OTP nomor HP; maksimal 5 laporan per nomor per hari; OTP dibatasi 5 permintaan per 15 menit | `rate-limiter.ts` |
| Kebocoran rahasia | Kunci Claude dan service role Supabase hanya di environment server; `.env*` tidak masuk git | `factory.ts`, `.gitignore` |
| Kebocoran data pribadi | Nomor HP, email, GPS petugas, biaya, dan foto yang disembunyikan tidak pernah ada di API publik | DTO publik di `src/domain/types.ts` |

### 2.2 Keamanan AI (OWASP Top 10 untuk Aplikasi LLM, 2025)

| Risiko OWASP | Bagaimana LaporRW menanganinya |
| --- | --- |
| LLM01 Prompt Injection | Teks warga dibungkus tag dan dibersihkan dari `<` `>`; system prompt menyatakan teks warga adalah data, bukan perintah; jawaban hanya bisa mengisi kolom skema. Diuji dengan deskripsi yang mencoba keluar dari tag dan kolom tambahan berisi perintah. |
| LLM02 Pengungkapan informasi sensitif | Prompt tidak memuat nomor HP, nama pelapor, atau GPS petugas; log `ai_runs` hanya menyimpan fitur, model, token, biaya, dan kode galat. |
| LLM05 Penanganan keluaran yang tidak aman | Keluaran di-parse lalu divalidasi Zod; tidak pernah dieksekusi atau dirender sebagai HTML; angka dan ID di teks dicek terhadap fakta. |
| LLM06 Wewenang berlebihan | AI tidak punya tool dan tidak bisa mengubah status, menugaskan, atau menautkan. Kode menautkan berdasarkan tabel keputusan; koordinator bisa membatalkan. |
| LLM09 Misinformasi | Skor dihitung kode; alasan dengan angka karangan diganti teks kode; ringkasan titik rawan yang tidak lolos pemeriksaan ditampilkan sebagai daftar fakta. |
| LLM10 Konsumsi tanpa batas | Batas biaya harian di database, batas waktu 30 detik, satu kali ulang, effort rendah, maksimal 3 foto per kasus, dan batas laporan per nomor HP. |

## 3. Etika

### 3.1 Manusia tetap memutuskan

AI di LaporRW adalah alat bantu perencanaan, bukan penilai teknis. Setiap hasil AI ditandai sebagai saran bagi staf. Petugas yang datang ke lokasi memberi keparahan yang berbobot paling besar. Koordinator bisa mengubah prioritas, menggabung, menolak duplikat, dan memisahkan laporan; setiap koreksi wajib beralasan dan tercatat (siapa, kapan, sebelum, sesudah). Prioritas yang ditetapkan koordinator tidak pernah ditimpa AI.

### 3.2 Keadilan antarwilayah

Wilayah dengan lebih sedikit warga yang memakai ponsel akan menghasilkan lebih sedikit laporan. Supaya jumlah laporan tidak menjadi satu-satunya penentu, bagian jumlah pelapor dibatasi 20% skor dan maksimal lima pelapor, sementara bagian umur menaikkan kasus yang lama menunggu. Ringkasan titik rawan selalu menyebut jumlah kasus yang menjadi dasarnya, supaya wilayah dengan sedikit laporan tidak terlihat bebas masalah. Rekomendasi lanjutan: pengurus RT bisa melaporkan atas nama warga yang tidak punya ponsel.

### 3.3 Privasi dan UU PDP (UU No. 27 Tahun 2022)

- **Persetujuan:** saat login pertama warga menyetujui bahwa nomor HP disimpan untuk mencegah laporan palsu dan bahwa foto serta teks laporan dianalisis AI (FR-67).
- **Minimisasi data:** nomor HP hanya untuk login dan batas laporan; tidak pernah tampil publik. Timeline publik menyebut peran, bukan nama.
- **Foto:** EXIF (termasuk lokasi GPS) dihapus di browser sebelum unggah; koordinator bisa menyembunyikan foto yang memperlihatkan wajah, pelat nomor, atau rumah pribadi, dan foto yang disembunyikan tidak dikirim ke AI.
- **Pihak ketiga:** foto dan teks diproses oleh Claude (Anthropic) lewat URL bertanda tangan yang berlaku 120 detik; hal ini disebutkan di persetujuan.

### 3.4 Transparansi

Warga melihat status, alasan prioritas, dan riwayat perubahan setiap kasus. Alasan prioritas dari AI hanya memuat angka yang benar-benar dari data. Kode sumber, aturan skor, dan bobotnya terbuka di repositori.

## 4. Tren

LaporRW mengikuti arah layanan aduan publik seperti LAPOR!, JAKI, Qlue, dan FixMyStreet, tetapi di tingkat RT/RW dan dengan dua pola AI yang sedang berkembang: keluaran terstruktur yang divalidasi skema (AI sebagai komponen yang bisa diuji, bukan kotak hitam), dan human-in-the-loop dengan log koreksi, yang menjadi syarat penting penggunaan AI di layanan publik.
