# Register Risiko LaporRW

Pemilik: Vincent. Kemungkinan (K) dan dampak (D): R = rendah, S = sedang, T = tinggi. Status: **Terkendali** (mitigasi sudah dibangun dan diuji), **Diterima** (risiko sisa disadari), **Terbuka** (mitigasi belum selesai). Ditinjau di setiap sprint review.

## Risiko produk dan AI

| ID | Risiko | K | D | Mitigasi | Bukti | Pemilik | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R01 | AI salah menilai bahaya sehingga urutan perbaikan keliru | S | T | AI hanya mengisi bagian bahaya (25%); keparahan petugas berbobot terbesar (40%); koordinator bisa mengubah prioritas; set akurasi per sprint | `urgency.test.ts`, `coordinator-corrections.test.ts`, `evals/` | Vincent | Terkendali |
| R02 | Penautan otomatis yang salah menyembunyikan bahaya kedua | S | T | Hanya `same` dengan keyakinan tinggi yang ditautkan; selain itu ditandai untuk koordinator; pemisahan selalu bisa dan tercatat | `duplicate-verdict-and-number-check.test.ts`, `coordinator-corrections.test.ts` | Vincent | Terkendali |
| R03 | Prompt injection lewat deskripsi atau teks di foto | S | S | Jawaban AI hanya mengisi kolom skema dan tidak memicu tindakan; teks warga dibungkus tag dan dibersihkan; ID kandidat diperiksa dua kali; kolom tambahan diabaikan | `claude-ai-service.test.ts`, kasus U20 dan D18 | Vincent | Terkendali |
| R04 | AI mati, lambat, atau kena batas laju | S | S | Batas waktu 30 detik, satu kali ulang, fallback kode untuk setiap fitur; laporan tetap tersimpan | `claude-ai-service.test.ts`, skenario S7 | Vincent | Terkendali |
| R05 | Biaya AI membengkak | R | S | Batas biaya harian di database (bawaan 3 USD), effort rendah, maks 3 foto per kasus, biaya setiap panggilan dicatat; set akurasi dibatasi `EVAL_BUDGET_USD` | `ai-budget-and-factory.test.ts` | Vincent | Terkendali |
| R06 | Kunci API Claude bocor | R | T | Kunci hanya di environment server; `.env*` diabaikan git; layanan AI hanya dibuat di server; tidak ada pemanggilan AI dari browser | `factory.ts`, `.gitignore` | Vincent, Yoseffino | Terkendali |
| R07 | Data pribadi terkirim ke AI atau tercatat di log | R | T | Prompt tanpa nomor HP dan nama; EXIF foto dihapus; foto yang disembunyikan koordinator tidak dikirim; `ai_runs` tanpa isi foto atau teks; persetujuan menyebut analisis AI (FR-67) | `ai-hooks-with-claude.test.ts` (tanpa nomor HP), `warga-phone-form.tsx` | Vincent | Terkendali |
| R08 | `after()` berhenti sebelum AI selesai | S | R | Kasus sudah punya skor baseline sejak dibuat; `maxDuration = 60`; koreksi koordinator memicu hitung ulang | `submit-report.ts`, route laporan | Vincent | Diterima (antrean job belum ada) |
| R09 | Ketidakadilan antarwilayah (warga dengan sedikit ponsel menghasilkan sedikit laporan) | S | S | Bagian pelapor dibatasi 20% dan maksimal 5 pelapor; bagian umur menaikkan kasus yang lama menunggu; koordinator memutuskan | `urgency.test.ts` | Vincent | Terkendali |
| R10 | AI mengarang angka atau ID di teks | S | S | Pemeriksa angka dan ID; teks yang gagal diganti teks kode atau dibuang | `claude-ai-service.test.ts` | Vincent | Terkendali |
| R11 | Foto tidak terjangkau model (Supabase lokal, URL kedaluwarsa) | S | R | AI tetap jalan dengan teks saja; URL bertanda tangan 120 detik | `claude-ai-service.test.ts` | Vincent | Terkendali |
| R12 | Fungsi SQL dan RLS belum diuji di database sungguhan | S | T | Uji integrasi basis data di Supabase staging sebelum v1.0.0 | Rencana pengujian §2 | Yoseffino, Vincent | Terbuka |
| R13 | Perilaku model berubah atau model dihentikan | R | S | Model diatur lewat `ANTHROPIC_MODEL`; set akurasi diulang setelah mengganti model | `evals/README.md` | Vincent | Terkendali |
| R14 | Label set akurasi tidak mewakili penilaian manusia | T | S | Label draf wajib ditinjau dan diganti nama penilai sebelum hasil dilaporkan | `evals/README.md` | Vincent | Terbuka |

## Risiko proyek

| ID | Risiko | K | D | Mitigasi | Pemilik | Status |
| --- | --- | --- | --- | --- | --- | --- |
| P01 | Waktu satu minggu tidak cukup | T | T | Must dulu; fitur Could hanya bila review Hari 4 mengizinkan (aturan Hari 4) | Semua | Terkendali |
| P02 | Fitur Could dibangun sebelum review Hari 4 | S | S | Logika Could terpisah di use case sendiri dan belum punya layar; tim memutuskan di review apakah layar dibuat | Vincent | Diterima |
| P03 | Anggota berhalangan | S | T | Setiap orang punya cadangan (Afif -> Yoseffino, Yoseffino -> Vincent, Vincent -> Afif) | Semua | Terkendali |
| P04 | Commit tidak terhitung untuk anggota (email git tidak terhubung ke akun) | S | T | Commit memakai email noreply GitHub akun masing-masing | Semua | Terkendali untuk Vincent |
| P05 | Kode berbeda di Windows dan CI | S | S | `.gitattributes` memaksa LF; CI menjalankan lint, typecheck, test, build di setiap PR | Vincent | Terkendali |
