# Peta desain warga (kanvas "LaporRW — Desain Warga v2") ke kode

Setiap layar di kanvas punya label di nama artboard dan catatan hijau di bawahnya. Label yang sama dipakai di komentar kode, jadi tim bisa mencari dengan `grep -r "W03" src`.

| Label | Layar | Route | File utama |
|---|---|---|---|
| W01 / W01-HP | Beranda | `/` | `src/app/page.tsx` |
| W02 / W02-HP | Masuk (nomor HP, tab Warga/Staf) | `/masuk` | `src/app/masuk/page.tsx`, `components/auth/login-panel.tsx`, `warga-phone-form.tsx`, `staff-login-form.tsx` |
| W03 / W03-HP | Masuk: Kode OTP | `/masuk/otp` | `src/app/masuk/otp/page.tsx`, `components/auth/warga-otp-form.tsx`, `otp-input.tsx`, `lib/login-flow.ts` |
| W04 / W04-HP | Semua Laporan | `/laporan` | `src/app/laporan/page.tsx`, `kasus-filter.tsx`, `pagination.tsx` |
| W05 / W05-HP | Detail Laporan | `/laporan/[id]` | `src/app/laporan/[id]/page.tsx` |
| W06 / W06-HP | Peta Kasus | `/peta` | `src/app/peta/page.tsx`, `components/map/*` |
| W07 / W07-HP | Buat Laporan | `/lapor/baru` | `src/app/lapor/baru/page.tsx`, `components/report/*` |
| W08 / W08-HP | Laporan Saya | `/laporan-saya` | `src/app/laporan-saya/page.tsx`, `my-laporan-list.tsx` |
| W09-HP | Menu burger terbuka | semua halaman | `components/site-header.tsx` |

| Label | Komponen | File |
|---|---|---|
| C01 | Navbar | `components/site-header.tsx`, `account-menu.tsx` |
| C02 | Kartu kasus | `components/kasus-card.tsx`, `status-badge.tsx` |
| C03 | Form masuk | `components/auth/login-panel.tsx` |
| C04 | Form laporan | `components/report/*` |
| C05 | Linimasa status | `components/kasus/status-timeline.tsx` |
| C06 | Peta | `components/map/case-map.tsx` |

## Alur masuk warga (W02 -> W03)

1. `/masuk`: warga mengisi nomor HP, nama (opsional), dan persetujuan, lalu menekan **Kirim kode OTP**. Server dipanggil lewat `POST /api/auth/otp/request`.
2. Data langkah 1 disimpan sementara di `sessionStorage` (`lib/login-flow.ts`), lalu browser pindah ke `/masuk/otp`.
3. `/masuk/otp`: warga mengisi 6 digit kode (`POST /api/auth/otp/verify`). Jika `sessionStorage` kosong (mis. halaman dibuka langsung), warga diarahkan kembali ke `/masuk`.
4. Setelah berhasil, warga diarahkan ke tujuan `lanjut` (default `/laporan`).
