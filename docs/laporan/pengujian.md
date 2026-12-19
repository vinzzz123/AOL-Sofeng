# Bab Pengujian

Bab laporan AOL (LO3) yang ditulis Vincent sebagai test lead. Rincian teknis ada di [rencana pengujian](../rencana-pengujian.md) dan angka terbaru di [laporan pengujian](../laporan-pengujian.md); bab ini menjelaskan pendekatan dan buktinya.

## 1. Pendekatan

Pengujian mengikuti empat tingkat yang diminta brief: unit, integrasi, sistem, dan penerimaan, ditambah satu tingkat khusus AI (set akurasi). Prinsipnya:

- **Logika murni dipisah dari I/O.** Aturan status, rumus urgensi, tabel keputusan duplikat, aturan jadwal, dan ukuran titik rawan ada di `src/domain` tanpa framework, sehingga diuji cepat tanpa database atau jaringan.
- **Port dan tiruan.** Use case bergantung pada antarmuka (repositori, `AiService`, `StructuredLlm`). Uji memakai repositori di memori dan model tiruan yang memutar jawaban yang sudah ditulis, termasuk jawaban rusak dan jahat. Tidak ada uji otomatis yang memanggil Claude sungguhan atau berbayar.
- **Setiap perubahan diuji otomatis.** GitHub Actions menjalankan lint, typecheck, test, dan build di setiap pull request ke `main`.
- **Setiap cacat diperbaiki di akar masalahnya** dan diberi uji regresi.

## 2. Unit dan integrasi

Per 12 Desember 2026: **172 uji di 26 file, semuanya lulus**, dijalankan dengan `npm test`. Kontribusi bagian AI: 80 uji baru (sebelumnya 92 uji).

| Kelompok | Contoh yang dibuktikan |
| --- | --- |
| Rumus urgensi (FR-60) | Bobot 40/25/20/15, batas P1-P4 tepat di 75/50/25, bagian pelapor dibatasi sehingga area ramai tidak mengalahkan kerusakan berbahaya |
| Tabel duplikat (FR-61) | Hanya `same` + keyakinan tinggi yang ditautkan; ID kandidat karangan ditolak |
| Layanan AI (FR-66) | Delapan jenis jawaban rusak (bukan JSON, di luar rentang, kolom hilang, terlalu panjang, penolakan, terpotong, kosong), batas waktu, galat jaringan, batas biaya habis, prompt injection: semuanya jatuh ke hasil kode dan tercatat |
| Koreksi koordinator (FR-44, FR-65) | Setiap koreksi wajib alasan dan tercatat; prioritas manual tidak ditimpa saat AI berjalan lagi; hanya koordinator yang boleh |
| Alur lengkap hook AI | Laporan kedua di titik yang sama ditautkan, jumlah pelapor berbeda naik, nomor HP yang sama dihitung sekali, prioritas dihitung ulang, dan log AI tidak memuat nomor HP |
| Saran jadwal (FR-64) | Setiap slot hasil algoritma lolos aturan FR-43 (tidak bentrok, dalam jam kerja, pekerjaan 2 orang saat keduanya bebas) |

Untuk memastikan uji benar-benar menangkap kesalahan, dua mutasi sengaja dimasukkan (pemeriksa angka dimatikan, tabel duplikat dibuat selalu menautkan); tiga uji langsung gagal, lalu kode dikembalikan.

## 3. Set akurasi AI

Uji unit membuktikan AI tidak bisa merusak alur, tetapi tidak membuktikan sarannya bagus. Untuk itu ada set akurasi di `evals/`: 20 kasus urgensi berlabel P1-P4 (target minimal 80% tepat atau selisih satu label), 20 pasangan laporan duplikat (target minimal 80% sama dengan label manusia), serta 10 skenario jadwal dan 10 titik rawan yang dinilai manusia 1-5. Set ini memanggil Claude sungguhan, sehingga dijalankan manual dengan `npm run eval` sekali per sprint dengan batas biaya. Hasilnya dicatat di laporan pengujian.

## 4. Sistem dan penerimaan

Uji sistem menjalankan sembilan skenario di situs yang ter-deploy (S1-S9 di rencana pengujian), termasuk skenario AI dimatikan dan laporan berisi prompt injection. UAT melibatkan teman sekelas yang memerankan Warga, Petugas, dan Koordinator di ponsel mereka; ukurannya adalah tugas berhasil, waktu mengisi laporan (target di bawah 2 menit), dan nilai saran AI 1-5.

## 5. Cacat yang ditemukan

Empat temuan selama pengembangan bagian AI, semuanya diperbaiki di akar masalahnya (rincian di laporan pengujian): uji migrasi yang gagal di Windows karena line ending, biaya panggilan AI yang gagal tidak tercatat, video ikut dikirim sebagai bukti ke AI, dan model bawaan yang tidak sesuai keputusan tim.

## 6. Keterbatasan

Fungsi SQL dan RLS baru diuji lewat repositori di memori dan pemeriksaan teks migrasi; uji di database Supabase sungguhan dijadwalkan sebelum v1.0.0. Set akurasi masih memakai label draf sampai ditinjau tim, uji sistem dijalankan di browser pada 12 Desember 2026, dan UAT dengan enam peserta (dua per peran) pada 16-18 Desember 2026: semua tugas selesai tanpa kendala, SUS belum diukur (rincian di [laporan-pengujian.md](../laporan-pengujian.md)).
