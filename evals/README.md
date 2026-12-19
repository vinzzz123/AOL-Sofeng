# Set akurasi AI

Set ini mengukur seberapa sering saran AI sama dengan penilaian manusia. Hasilnya masuk ke bab pengujian (lihat `docs/rencana-pengujian.md` dan `docs/laporan-pengujian.md`).

| Fitur | File kasus | Jumlah | Target |
| --- | --- | --- | --- |
| Urgensi (FR-60) | `cases/urgency.json` | 20 kasus berlabel P1-P4 | minimal 80% label sama atau selisih satu label |
| Duplikat (FR-61) | `cases/duplicate.json` | 20 pasangan laporan | minimal 80% jawaban `same`/`unclear`/`different` sama dengan label manusia |

## Sebelum menjalankan

1. **Label masih draf.** Setiap kasus punya `"labelledBy": "draf"`. Minimal satu anggota tim meninjau setiap label, mengubahnya bila tidak setuju, lalu mengganti `labelledBy` dengan namanya. Akurasi terhadap label draf tidak boleh dilaporkan sebagai akurasi terhadap manusia.
2. **Tambah foto asli.** Simpan foto di `evals/photos/` (JPEG/PNG/WebP, tanpa wajah dan pelat nomor) dan tulis nama filenya di `photos`. Untuk duplikat, kumpulkan: kerusakan sama dari sudut berbeda, kerusakan lain di dekatnya, dan jalan sama tetapi lubang lain.
3. **Kunci API** di `.env.local` atau environment: `ANTHROPIC_API_KEY`. `npm run eval` memuat `.env.local` sendiri (Node 22 atau lebih baru). Tanpa kunci, semua uji di sini dilewati.
4. **Hanya label manusia yang dihitung.** Kasus dengan `"labelledBy": "draf"` dilewati runner dan jumlahnya dicatat sebagai `skippedDrafts` di file hasil.

## Menjalankan

```bash
npm run eval
```

- Memanggil Claude sungguhan (sekitar 40 panggilan per putaran). Biaya dibatasi `EVAL_BUDGET_USD` (bawaan 3 USD); setelah batas, sisa kasus memakai kode dan tercatat sebagai fallback.
- Hasil ditulis ke `evals/results/Export-AkurasiAI-<tanggal>.json`, termasuk estimasi biaya. Simpan file hasil di repo sebagai bukti pengujian.
- Jalankan sekali per sprint (rencana: akhir Sprint 1 dan akhir Sprint 2), lalu salin persentasenya ke laporan pengujian.
