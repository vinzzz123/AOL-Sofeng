# Laporan Pengujian LaporRW

Pemilik: Vincent (test lead). Mengikuti [rencana-pengujian.md](rencana-pengujian.md). Perbarui laporan ini setiap kali satu tingkat pengujian dijalankan; isi bagian yang masih **belum dijalankan** dengan hasil nyata, jangan dengan perkiraan.

## Ringkasan status (12 Desember 2026, branch `feat/ai-service`)

| Tingkat | Status | Hasil |
| --- | --- | --- |
| Lint | Dijalankan | 0 galat, 0 peringatan |
| Typecheck | Dijalankan | Lulus |
| Unit + integrasi (Vitest) | Dijalankan | **172 dari 172 lulus**, 26 file uji (sebelumnya 92 uji di 16 file) |
| Build produksi (`next build`) | Dijalankan | Lulus; 5 route koordinator baru terdaftar |
| Integrasi basis data (Supabase sungguhan) | **Belum dijalankan** | Menunggu proyek Supabase staging |
| Akurasi AI (`npm run eval`) | **Belum dijalankan** | Menunggu label ditinjau tim, foto asli, dan persetujuan biaya (sekitar 51 panggilan, dibatasi 3 USD) |
| Sistem (S1-S9) | **Belum dijalankan** | Hari 7, di situs ter-deploy |
| Penerimaan (UAT) | **Belum dijalankan** | Hari 7 |

Setiap commit di branch ini juga diuji terpisah (typecheck dan Vitest di worktree sementara): 116, 159, 166, 171, lalu 172 uji, semuanya lulus.

## Rincian uji otomatis

| File | Jumlah | Cakupan |
| --- | --- | --- |
| `tests/infrastructure/claude-ai-service.test.ts` | 28 | Urgensi, duplikat, penjelasan jadwal, ringkasan titik rawan; 8 jenis jawaban rusak; galat jaringan dan batas waktu; batas biaya; prompt injection; foto gagal dimuat |
| `tests/staff/mock-store.test.ts` | 18 | Alur layar staf di data tiruan (Afif) |
| `tests/domain/duplicate-verdict-and-number-check.test.ts` | 11 | Setiap baris tabel keputusan duplikat; pemeriksa angka dan ID |
| `tests/lib/auth-helpers.test.ts`, `tests/lib/report-helpers.test.ts` | 9 + 9 | Login, persetujuan, formulir laporan |
| `tests/application/coordinator-corrections.test.ts` | 7 | Ubah prioritas, gabung, bukan duplikat, pisahkan; peran dan alasan; prioritas manual tidak ditimpa AI |
| `tests/domain/urgency.test.ts` | 7 | Rumus, batas P1-P4, batas pelapor, umur, skor manual, baseline |
| `tests/domain/schedule-suggestion.test.ts` | 7 | Urutan greedy, slot paling awal, pekerjaan 2 orang, semua slot lolos FR-43, hari libur dan malam, kasus tak terjadwal |
| `tests/staff/schedule.test.ts`, `tests/ui/kasus-query.test.ts` | 7 + 7 | Aturan kalender, kueri daftar kasus |
| `tests/domain/hotspot.test.ts` | 6 | Waktu selesai sampai muncul lagi, rata-rata lapor sampai selesai, batas 30 hari, klaster, ringkasan kode |
| `tests/domain/media.test.ts` | 6 | Jenis dan ukuran file |
| `tests/application/could-features.test.ts` | 5 | Saran jadwal dan titik rawan dengan dan tanpa AI |
| `tests/infrastructure/ai-budget-and-factory.test.ts` | 5 | Batas biaya sejak tengah malam WIB, estimasi biaya, konfigurasi env, pemilihan layanan AI |
| `tests/domain/status.test.ts` | 5 | Aturan perubahan status per peran |
| File lain (route, laporan, geo, migrasi, label, timeline, rupiah, laporan saya, nama ekspor) | 40 | Lihat masing-masing file |

## Cacat yang ditemukan dan diperbaiki

| ID | Temuan | Akar masalah | Perbaikan |
| --- | --- | --- | --- |
| BUG-01 | Uji migrasi gagal di Windows (`SET search_path ... \nAS $$` tidak ditemukan) | Repo tanpa `.gitattributes`; `core.autocrlf=true` mengubah SQL menjadi CRLF saat checkout | `.gitattributes` memaksa LF untuk semua file (commit `ab28170`) |
| BUG-02 | Biaya panggilan AI yang jawabannya ditolak tercatat 0, sehingga batas biaya bisa terlampaui | Hook lama mencatat galat tanpa token karena layanan melempar exception | Layanan mengembalikan hasil kode beserta token dan biaya panggilan yang gagal; hook mencatatnya |
| BUG-03 | Path video ikut dikirim sebagai "bukti" ke AI | Hook mengambil semua bukti tanpa melihat jenis media | Hanya foto yang dikirim; frame video masuk sebagai foto biasa (keputusan 2026-12-11) |
| BUG-04 | Model bawaan `claude-sonnet-4-5` tidak sesuai keputusan tim | Placeholder di konfigurasi | `claude-opus-5-5` dengan effort rendah; bisa diganti lewat `ANTHROPIC_MODEL` |

## Hasil set akurasi AI

**Belum dijalankan.** Setelah `npm run eval`, salin dari `evals/results/Export-AkurasiAI-<tanggal>.json`:

| Fitur | Target | Sprint 1 | Sprint 2 |
| --- | --- | --- | --- |
| Urgensi (20 kasus) | minimal 80% tepat atau selisih satu label | - | - |
| Duplikat (20 pasangan) | minimal 80% sama dengan label manusia | - | - |
| Saran jadwal (10 skenario) | rata-rata nilai manusia | - | - |
| Titik rawan (10 area) | rata-rata nilai manusia | - | - |

## Hasil uji sistem dan UAT

**Belum dijalankan.** Isi tabel skenario S1-S9 (lulus/gagal, bukti tangkapan layar atau rekaman) dan ringkasan UAT (persentase tugas berhasil per peran, rata-rata waktu laporan, rata-rata nilai saran AI, masukan utama).

## Keterbatasan yang diketahui

- Fungsi SQL baru (`sum_ai_cost_since`, tabel `ai_corrections`) dan fungsi PostGIS belum diuji di database sungguhan; uji otomatis memakai repositori di memori.
- `after()` di Next.js bersifat best-effort: bila fungsi berhenti sebelum AI selesai, kasus tetap memakai skor baseline sampai dihitung ulang (lihat R08 di register risiko).
- Set akurasi masih memakai label draf; persentasenya baru bermakna setelah label ditinjau tim.
