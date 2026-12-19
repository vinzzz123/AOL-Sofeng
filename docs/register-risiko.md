# Register Risiko LaporRW

Pemilik: Vincent. Kemungkinan (K) dan dampak (D): R = rendah, S = sedang, T = tinggi. Status: **Terkendali** (mitigasi sudah dibangun dan diuji), **Diterima** (risiko sisa disadari), **Terbuka** (mitigasi belum selesai), **Terkendali sebagian** (mitigasi berjalan tetapi cakupannya terbatas), **Ditutup** (risiko tidak lagi berlaku), **Terjadi** (risiko sudah terjadi). Risiko sisa: tingkat risiko yang tersisa setelah mitigasi (R, S, T). Ditinjau di setiap sprint review.

## Risiko produk dan AI

| ID | Risiko | K | D | Mitigasi | Bukti | Pemilik | Risiko sisa | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R01 | AI salah menilai bahaya sehingga urutan perbaikan keliru | S | T | AI hanya mengisi bagian bahaya (25%); keparahan petugas berbobot terbesar (40%); koordinator bisa mengubah prioritas; set akurasi per sprint | `urgency.test.ts`, `coordinator-corrections.test.ts`, `evals/` | Vincent | R | Terkendali |
| R02 | Penautan otomatis yang salah menyembunyikan bahaya kedua | S | T | Hanya `same` dengan keyakinan tinggi yang ditautkan; selain itu ditandai untuk koordinator; pemisahan selalu bisa dan tercatat | `duplicate-verdict-and-number-check.test.ts`, `coordinator-corrections.test.ts` | Vincent | R | Terkendali |
| R03 | Prompt injection lewat deskripsi atau teks di foto | S | S | Jawaban AI hanya mengisi kolom skema dan tidak memicu tindakan; teks warga dibungkus tag dan dibersihkan; ID kandidat diperiksa dua kali; kolom tambahan diabaikan | `claude-ai-service.test.ts`, kasus U20 dan D18 | Vincent | R | Terkendali |
| R04 | AI mati, lambat, atau kena batas laju | S | S | Batas waktu 30 detik, satu kali ulang, fallback kode untuk setiap fitur; laporan tetap tersimpan | `claude-ai-service.test.ts`, skenario S7 | Vincent | R | Terkendali |
| R05 | Biaya AI membengkak | R | S | Batas biaya harian di database (bawaan 3 USD, diatur 1 USD di aplikasi lewat `AI_DAILY_BUDGET_USD`), effort rendah, maks 3 foto per kasus, biaya setiap panggilan dicatat; set akurasi dibatasi `EVAL_BUDGET_USD` | `ai-budget-and-factory.test.ts` | Vincent | R | Terkendali |
| R06 | Kunci API Claude bocor | R | T | Kunci hanya di environment server; `.env*` diabaikan git; layanan AI hanya dibuat di server; tidak ada pemanggilan AI dari browser | `factory.ts`, `.gitignore` | Vincent, Yoseffino | R | Terkendali |
| R07 | Data pribadi terkirim ke AI atau tercatat di log | R | T | Prompt tanpa nomor HP dan nama; EXIF foto dihapus; foto yang disembunyikan koordinator tidak dikirim; `ai_runs` tanpa isi foto atau teks; persetujuan menyebut analisis AI (FR-67) | `ai-hooks-with-claude.test.ts` (tanpa nomor HP), `warga-phone-form.tsx` | Vincent | R | Terkendali |
| R08 | `after()` berhenti sebelum AI selesai | S | R | Kasus sudah punya skor baseline sejak dibuat; `maxDuration = 60`; koreksi koordinator memicu hitung ulang | `submit-report.ts`, route laporan | Vincent | S | Diterima (antrean job belum ada) |
| R09 | Ketidakadilan antarwilayah (warga dengan sedikit ponsel menghasilkan sedikit laporan) | S | S | Bagian pelapor dibatasi 20% dan maksimal 5 pelapor; bagian umur menaikkan kasus yang lama menunggu; koordinator memutuskan | `urgency.test.ts` | Vincent | S | Terkendali |
| R10 | AI mengarang angka atau ID di teks | S | S | Pemeriksa angka dan ID; teks yang gagal diganti teks kode atau dibuang | `claude-ai-service.test.ts` | Vincent | R | Terkendali |
| R11 | Foto tidak terjangkau model (Supabase lokal, URL kedaluwarsa) | S | R | AI tetap jalan dengan teks saja; URL bertanda tangan 120 detik | `claude-ai-service.test.ts` | Vincent | R | Terkendali |
| R12 | Fungsi SQL dan RLS belum diuji di database sungguhan | S | T | Uji integrasi basis data dan RLS di Supabase hosting | `npm run db:check` 25/25 (13 Des) dan uji keamanan langsung 44/46 (18 Des) di Supabase hosting | Yoseffino, Vincent | R | Terkendali |
| R13 | Perilaku model berubah atau model dihentikan | R | S | Model diatur lewat `ANTHROPIC_MODEL`; set akurasi diulang setelah mengganti model | `evals/README.md` | Vincent | R | Terkendali |
| R14 | Label set akurasi tidak mewakili penilaian manusia | T | S | Label draf tidak dihitung (`skippedDrafts`); hanya label manusia yang dinilai tanpa melihat draf yang dipakai | `evals/results/Export-AkurasiAI-2026-12-19.json` | Vincent | S | Terkendali sebagian (13 dari 40 kasus, satu penilai) |

## Risiko proyek

| ID | Risiko | K | D | Mitigasi | Pemilik | Risiko sisa | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P01 | Waktu satu minggu tidak cukup | T | T | Must dulu; fitur Could hanya bila review Hari 4 mengizinkan (aturan Hari 4) | Semua | R | Terkendali |
| P02 | Fitur Could dibangun sebelum review Hari 4 | S | S | Logika Could terpisah di use case sendiri dan belum punya layar; tim memutuskan di review apakah layar dibuat | Vincent | R | Ditutup (review Hari 4 memutuskan fitur Could tidak dilanjutkan; kodenya dihapus melalui PR #9) |
| P03 | Anggota berhalangan | S | T | Setiap orang punya cadangan (Afif -> Yoseffino, Yoseffino -> Vincent, Vincent -> Afif) | Semua | T | Terjadi (setelah presentasi 15 Des dua anggota belum merespons; Vincent menyelesaikan pengumpulan, kontribusi dicatat dari bukti repository) |
| P04 | Commit tidak terhitung untuk anggota (email git tidak terhubung ke akun) | S | T | Commit memakai email noreply GitHub akun masing-masing | Semua | R | Terkendali (semua commit di `main` terhubung ke akun GitHub penulisnya) |
| P05 | Kode berbeda di Windows dan CI | S | S | `.gitattributes` memaksa LF; CI menjalankan lint, typecheck, test, build di setiap PR | Vincent | R | Terkendali |

## Risiko keamanan (temuan audit 18 Des dan uji langsung 19 Des)

Dari audit keamanan di Lampiran 8 proposal PKM-KC. K dan D mengikuti tingkat temuan audit.

| ID | Risiko | K | D | Mitigasi | Bukti | Pemilik | Risiko sisa | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| S01 | Login staf tanpa penguncian setelah salah password berulang (K-02); hanya batas bawaan Supabase Auth per alamat IP | S | S | Rencana: kunci sementara setelah 5 kali gagal dalam 15 menit per email, memakai tabel `rate_limit_events` | Uji D-3 | Vincent | S | Terbuka |
| S02 | Header keamanan HTTP belum diatur (K-03): CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy (uji H-1 di situs langsung 19 Des; HSTS sudah dikirim Vercel) | S | S | Rencana: header di `next.config.ts`; CSP diuji dulu agar peta dan foto tetap tampil | Uji H-1 | Vincent | S | Terbuka |
| S03 | Body permintaan divalidasi sebelum pemeriksaan login, sehingga orang luar bisa melihat pesan validasi (K-05) | R | R | Rencana: periksa login lebih dulu pada endpoint yang wajib login | Uji A-2, A-4 | Vincent | R | Terbuka |
| S04 | Cookie sesi tidak bertanda Secure di situs HTTPS (uji D-5 di situs langsung, 19 Des); HSTS dari Vercel mengurangi risiko | R | S | `withSecureSessionCookie` memasang `secure` di production | `tests/infrastructure/supabase-cookie-secure.test.ts` | Vincent | R | Diperbaiki (PR #17; di situs langsung cookie sesi baru bertanda Secure, diperiksa 19 Des) |
