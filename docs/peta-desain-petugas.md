# Peta desain petugas (P01-P05) ke kode

Label yang sama ada di nama papan kanvas "LaporRW — Desain Warga v2" dan di komentar `// [P0x]` pada kode. Cari dengan `grep -r "P03" src`.

| Label | Layar | Rute | File utama |
|---|---|---|---|
| P00 | Header petugas (desktop) dan menu bawah (HP) | semua halaman petugas | `components/staff/petugas-header.tsx`, `petugas-bottom-nav.tsx`, `logout-button.tsx`, `app/(staf)/layout.tsx` |
| P01 / P01-HP | Beranda Petugas | `/petugas` | `app/(staf)/petugas/page.tsx` |
| P02 / P02-HP | Tugas Saya (chip Semua, Verifikasi, Penilaian, Perbaikan) | `/tugas` | `app/(staf)/tugas/page.tsx` |
| P03 / P03-HP | Verifikasi | `/tugas/[id]/verifikasi` | `components/staff/verification-form.tsx`, `task-header.tsx`, `photo-capture.tsx` |
| P04 / P04-HP | Penilaian | `/tugas/[id]/penilaian` | `components/staff/assessment-form.tsx`, `rupiah-input.tsx` |
| P05 / P05-HP | Perbaikan | `/tugas/[id]/perbaikan` | `components/staff/repair-panel.tsx` |

## Perbedaan kecil dari draf (sengaja)
- P03: tombol "Tolak (alasan wajib)" membuka kolom alasan; di sana ada "Tolak laporan" dan "Kembali". Tombol "Cek lokasi saya" muncul sebelum GPS diambil, lalu diganti banner hijau atau kuning.
- P04: kolom "Catatan (opsional)" tetap ada di kode, belum ada di draf.
- P05: label "opsional" pada durasi dan biaya sebenarnya mengikuti aturan kode (schema), draf belum menulisnya. Judul kasus ada di kepala halaman, bukan di dalam kartu.
- Tugas Saya membuka tab "Semua" secara bawaan (`/tugas`); tab lain lewat `?tab=verifikasi|penilaian|perbaikan`.
- Header koordinator belum diubah (masih gaya lama); menyusul di langkah koordinator.
