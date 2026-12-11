# Peta desain koordinator (K01-K05) ke kode

Label yang sama ada di nama papan kanvas "LaporRW — Desain Warga v2" dan di komentar `// [K0x]` pada kode. Cari dengan `grep -r "K03" src`.

Koordinator **tidak memakai navbar**. Pindah halaman lewat kartu di Beranda (K01) dan tombol kembali di tiap halaman. Tombol Keluar hanya ada di Beranda.

| Label | Layar | Rute | File utama |
|---|---|---|---|
| K00 | Bar tipis (kembali / Keluar) | semua halaman koordinator | `components/staff/koord-bar.tsx`, `logout-button.tsx` |
| K01 / K01-HP | Beranda Koordinator | `/koordinator` | `app/(staf)/koordinator/page.tsx` |
| K02 / K02-HP | Antrian Prioritas | `/antrian` | `app/(staf)/antrian/page.tsx` |
| K03 / K03-HP | Tugaskan Petugas | `/antrian/[id]/tugaskan` | `app/(staf)/antrian/[id]/tugaskan/page.tsx`, `components/staff/assign-form.tsx` |
| K04 / K04-HP | Kalender Jadwal | `/kalender` | `app/(staf)/kalender/page.tsx`, `components/staff/schedule-form.tsx` |
| K05 / K05-HP | Koreksi Kasus | `/kasus/[id]` | `app/(staf)/kasus/[id]/page.tsx`, `correction-form.tsx`, `case-controls.tsx` |

## Catatan
- Jam kerja di kalender mengikuti `WORKING_HOURS` di `config/constants.ts` (08:00-17:00), bukan angka 16:00 di draf lama.
- Kalender desktop menampilkan 3 hari berturut-turut (6 lajur); di HP hanya hari pertama. Tombol Sebelumnya/Berikutnya menggeser 1 hari.
- K03: jika jumlah petugas 2, pilihan "Petugas" dinonaktifkan. Tugas (Verifikasi atau Penilaian) ditentukan status kasus, ditampilkan sebagai kotak baca-saja.
- K05: kartu "Riwayat koreksi" ada di kode, belum ada di draf. Tombol kembali menuju Antrian.
- File lama `components/staff/staff-header.tsx` dan `stat-tile.tsx` tidak dipakai lagi; hapus kalau masih ada di repo.
