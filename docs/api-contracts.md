# Kontrak API Tahap 1 - LaporRW

Dokumen ini menjadi acuan paralel antara frontend (Afif), backend/database (Yoseffino), dan modul AI (Vincent). Semua response error memakai bentuk seragam:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Penjelasan ringkas dalam Bahasa Indonesia",
    "details": {}
  }
}
```

## 1. Autentikasi Warga & Staff

### `POST /api/auth/otp/request`
- Akses: Publik
- Rate limit: maks 5 permintaan / 15 menit per nomor HP, cooldown 60 detik (HTTP `429` + header `Retry-After`).
- Request:
  ```json
  { "phone": "08110000011" }
  ```
- Response `200`:
  ```json
  { "ok": true, "phoneMasked": "+628****011", "retryAfterSeconds": 60 }
  ```

### `POST /api/auth/otp/verify`
- Akses: Publik (membuat sesi cookie Supabase + profil `warga` pada login pertama)
- Catatan FR-02 & FR-67: `consentAccepted` wajib `true` saat login pertama. Jika `displayName` kosong/null, default `"Warga"`.
- Request:
  ```json
  {
    "phone": "+628110000011",
    "token": "123456",
    "displayName": "Budi Santoso",
    "consentAccepted": true
  }
  ```
- Response `200`:
  ```json
  {
    "user": {
      "id": "00000000-0000-4000-8000-000000000011",
      "role": "warga",
      "displayName": "Budi Santoso",
      "consentAcceptedAt": "2026-12-11T08:00:00.000Z"
    }
  }
  ```

### `POST /api/auth/staff/login`
- Akses: Publik (khusus `petugas` dan `koordinator`, `403` jika akun `warga` atau nonaktif)
- Request:
  ```json
  { "email": "petugas1.demo@laporrw.local", "password": "********" }
  ```
- Response `200`:
  ```json
  {
    "user": {
      "id": "00000000-0000-4000-8000-000000000002",
      "email": "petugas1.demo@laporrw.local",
      "displayName": "Petugas Lapangan 1",
      "role": "petugas"
    }
  }
  ```

### `POST /api/auth/logout`
- Akses: siapa saja yang punya sesi (warga atau staf)
- Mengakhiri sesi **di perangkat ini saja** (`signOut({ scope: 'local' })`); sesi di HP atau browser lain tetap aktif. Cookie sesi dihapus.
- Request: `{}`
- Response `200`: `{ "ok": true }`
- Galat: `502 LOGOUT_FAILED` bila Supabase menolak; `503 SUPABASE_NOT_CONFIGURED` di mode pengembangan tanpa database.

### `POST /api/staff/users`
- Akses: `koordinator` saja (`401`/`403` untuk peran lain, FR-04)
- Request:
  ```json
  {
    "email": "petugas3@laporrw.local",
    "password": "PasswordKuat123",
    "displayName": "Petugas Lapangan 3",
    "role": "petugas",
    "phone": null
  }
  ```
- Response `201`:
  ```json
  {
    "user": {
      "id": "00000000-0000-4000-8000-000000000009",
      "email": "petugas3@laporrw.local",
      "displayName": "Petugas Lapangan 3",
      "role": "petugas",
      "isActive": true
    }
  }
  ```

## 2. Upload Bukti Media (Signed Upload + Validasi Server)

Alur 3 langkah (FR-14, NFR-05, NFR-06):
1. `POST /api/uploads/sign` untuk mendapat `signedUrl` ke bucket staging (`laporan-staging`).
2. Browser `PUT` file biner ke `signedUrl`.
3. `POST /api/uploads/verify`: server cek magic bytes (`JPG/PNG/WebP/MP4`), cek ukuran (foto maks 5 MB, video maks 50 MB), cek durasi MP4 `<= 30` detik, hapus EXIF foto, pindahkan ke `laporan-media`, dan kembalikan `verificationToken`.

### `POST /api/uploads/sign`
- Akses: Login (`warga` hanya `stage: "laporan"`, staff boleh `laporan | verifikasi | selesai`)
- Request:
  ```json
  { "mimeType": "image/jpeg", "sizeBytes": 245120, "stage": "laporan" }
  ```
- Response `200`: lihat `mocks/api/uploads-sign.json`.

### `POST /api/uploads/verify`
- Akses: Login pemilik file staging (`stagingPath` wajib diawali `<user_id>/`)
- Request:
  ```json
  {
    "stagingPath": "00000000-0000-4000-8000-000000000011/sample.jpg",
    "stage": "laporan",
    "declaredMimeType": "image/jpeg"
  }
  ```
- Response `200`: lihat `mocks/api/uploads-verify.json`. Error validasi media mengembalikan `422 INVALID_MEDIA`.

## 3. Laporan Warga & Tracking Publik

### `POST /api/laporan`
- Akses: `warga` dengan `consentAcceptedAt` terisi.
- Validasi: `damageType` (7 tipe FR-15), `description` (3..2000 char), `lat`/`lng` dalam `SERVICE_AREA_BOUNDS` (`422 OUTSIDE_SERVICE_AREA`), `attachmentTokens` 1..3 token valid dari `/api/uploads/verify`, maks 5 laporan/HP/hari (`429 DAILY_REPORT_LIMIT_EXCEEDED`).
- Perilaku NFR-03: simpan `Kasus` + `Laporan` + `Bukti` + `StatusEvent` terlebih dahulu, lalu jadwalkan `triggerAiAfterReportSaved` via `after()` di background.
- Request:
  ```json
  {
    "damageType": "jalan_rusak",
    "description": "Lubang aspal cukup dalam di depan blok C dekat tikungan.",
    "lat": -6.2005,
    "lng": 106.7825,
    "addressHint": "Jalan Anggrek No. 12",
    "attachmentTokens": ["<verificationToken>"]
  }
  ```
- Response `201`: lihat `mocks/api/laporan-create.json`.

### `GET /api/kasus`
- Akses: Publik (tanpa login)
- Query params: `status` (`active` atau salah satu dari 8 status), `damageType`, `priority` (`P1..P4`), `page` (default `1`), `pageSize` (default `20`, maks `50`).
- Privasi: bebas nomor HP, email, koordinat petugas, biaya estimasi, dan foto tersembunyi.
- Response `200`: lihat `mocks/api/kasus-list.json`.

### `GET /api/kasus/[id]`
- Akses: Publik (tanpa login)
- Privasi: `timeline` hanya mencantumkan `actorRole` (bukan nama staf), `evidence` menyaring `hiddenByBoss = false`, `assessmentSummary` tidak memuat `estimatedCostIdr` (FR-24), `verificationSummary` tidak memuat koordinat GPS petugas (NFR-06).
- Response `200`: lihat `mocks/api/kasus-detail.json`.

### `GET /api/me/laporan`
- Akses: Warga login (`401` jika belum login)
- Response `200`: lihat `mocks/api/me-laporan.json`.

## 4. Koreksi Koordinator atas Hasil AI (FR-44, FR-65)

Semua endpoint di bagian ini khusus `koordinator` (`401` belum login, `403` peran lain), wajib `reason` 3..500 karakter, dan setiap koreksi dicatat ke tabel `ai_corrections` (siapa, kapan, alasan, sebelum, sesudah). Prioritas kasus yang berubah dihitung ulang di latar belakang. `id` harus berformat `KS-0001` (`400 INVALID_KASUS_ID`).

### `POST /api/staff/kasus/[id]/prioritas`
- Request: `{ "label": "P1", "reason": "Dekat sekolah, banyak anak lewat" }`
- Perilaku: skor dijepit ke rentang label (P1 75-100, P2 50-74, P3 25-49, P4 0-24) dan dikunci sebagai manual; AI tidak pernah menimpanya. `reason` menjadi `priorityReason` yang tampil publik, sama seperti catatan perubahan status.
- Response `200`: `{ "kasusId": "KS-0012", "label": "P1", "score": 75 }`

### `POST /api/staff/kasus/[id]/gabungkan`
- Request: `{ "targetKasusId": "KS-0003", "reason": "Foto menunjukkan lubang yang sama" }`. `targetKasusId` boleh kosong: dipakai `possibleDuplicateOf` dari AI.
- Perilaku: semua laporan kasus `[id]` pindah ke kasus tujuan; jumlah pelapor berbeda dihitung ulang; kasus yang kosong menjadi `DITOLAK` dengan catatan "Digabung ke ...".
- Response `200`: `{ "kasusId": "KS-0014", "targetKasusId": "KS-0003", "mergedLaporanIds": ["LP-0021"] }`
- Galat: `400 NO_DUPLICATE_TARGET`, `400 INVALID_DUPLICATE_TARGET`, `409 KASUS_CLOSED`.

### `POST /api/staff/kasus/[id]/bukan-duplikat`
- Request: `{ "reason": "Lubang berbeda, beda sisi jalan" }`
- Perilaku: tanda "kemungkinan duplikat" dari AI dihapus.
- Response `200`: `{ "kasusId": "KS-0014" }`; `409 NOT_POSSIBLE_DUPLICATE` bila kasus tidak ditandai.

### `POST /api/staff/kasus/[id]/pisahkan`
- Request: `{ "laporanId": "LP-0021", "reason": "Ternyata lubang lain di seberang jalan" }`
- Perilaku: laporan dipindah ke kasus baru (`DILAPORKAN`); kedua kasus dihitung ulang prioritasnya.
- Response `200`: `{ "kasusId": "KS-0003", "laporanId": "LP-0021", "newKasusId": "KS-0031" }`
- Galat: `404 LAPORAN_NOT_IN_KASUS`, `409 SPLIT_NOT_ALLOWED` (mis. laporan satu-satunya).

### `GET /api/staff/kasus/[id]/koreksi`
- Response `200`: `{ "items": [{ "kind": "priority_override", "actorId": "...", "reason": "...", "before": "P3 (skor 40, baseline)", "after": "P1 (skor 75, manual)", "createdAt": "..." }] }`
- `kind`: `priority_override`, `duplicate_merged`, `duplicate_dismissed`, `laporan_split`. Cocok untuk riwayat koreksi di layar kasus koordinator.
