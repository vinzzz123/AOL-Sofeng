# Integrasi Modul AI

Panduan modul AI untuk tim (pemilik: Vincent). Kontrak endpoint ada di [api-contracts.md](api-contracts.md) bagian 4; arsitektur dan diagram di [laporan/arsitektur-dan-uml.md](laporan/arsitektur-dan-uml.md).

## Isi modul

| File | Peran |
| --- | --- |
| `src/infrastructure/ai/contracts.ts` | Antarmuka `AiService`: `scoreUrgency`, `checkDuplicate`, `explainSchedule`, `summariseHotspots` |
| `src/infrastructure/ai/claude-ai-service.ts` | Implementasi Claude: validasi jawaban, tabel keputusan, pemeriksa angka, fallback |
| `src/infrastructure/ai/stub-ai-service.ts` | Hasil kode tanpa AI; dipakai bila tidak ada kunci dan sebagai fallback |
| `src/infrastructure/ai/features/*.ts` | Satu file prompt + skema per fitur |
| `src/infrastructure/ai/hooks.ts` | Dipanggil setelah laporan tersimpan, setelah verifikasi, setelah pelapor bertambah, setelah koreksi |
| `src/infrastructure/ai/factory.ts` | `createAiService()`: Claude bila `ANTHROPIC_API_KEY` ada, selain itu stub |
| `src/domain/urgency.ts`, `duplicate-verdict.ts`, `number-check.ts`, `schedule-suggestion.ts`, `hotspot.ts` | Aturan murni yang dipakai AI dan bisa dipakai modul lain |
| `src/application/coordinator-corrections.ts` | Koreksi koordinator (FR-44, FR-65) |
| `src/application/suggest-schedule.ts`, `summarise-hotspots.ts` | Fitur Could (FR-64, FR-63) |

## Menyalakan AI

1. Jalankan migrasi `supabase/migrations/20261212000001_ai_corrections_and_cost.sql` (tabel `ai_corrections`, fungsi `sum_ai_cost_since`).
2. Isi env server: `ANTHROPIC_API_KEY`, opsional `ANTHROPIC_MODEL` (bawaan `claude-opus-5-5`) dan `AI_DAILY_BUDGET_USD` (bawaan 3).
3. Tanpa kunci, aplikasi tetap jalan dengan skor dan aturan kode. Untuk demo tanpa biaya, kosongkan kunci.
4. Foto dikirim ke Claude sebagai URL bertanda tangan. API Claude hanya menerima URL HTTPS; di Supabase lokal (`http://localhost`) server mengambil foto dan mengirimnya sebagai base64 (maks 5 MB per foto). Alasan galat dari API ditulis ke log server (`llm_call_failed`), sedangkan `ai_runs` menyimpan kodenya.

## Memanggil dari route server

Selalu jalankan di latar belakang dengan `after()` agar pengguna tidak menunggu AI (NFR-03), dan ambil `aiService` dari `createServerDeps()`.

```ts
import { after } from 'next/server';
import { triggerAiAfterVerified } from '@/infrastructure/ai/hooks';

const { repo, aiRuns, aiService } = createServerDeps();
// ... simpan verifikasi dan ubah status ...
after(() => triggerAiAfterVerified({ kasusId, deps: { repo, aiRuns, aiService } }).catch(() => undefined));
```

Hook tidak pernah menimpa prioritas manual dan mencatat setiap panggilan ke `ai_runs`.

## Yang masih perlu dari anggota lain

| Untuk | Pekerjaan | Kebutuhan |
| --- | --- | --- |
| Selesai (2026-12-12) | `triggerAiAfterVerified` dipanggil setelah verifikasi petugas di `application/staff-workflow.ts` (lewat `after()`); teruji di browser: P3 49 menjadi P2 60 | FR-60 |
| Yoseffino | Jalankan migrasi `20261212000002_staff_workflow.sql` dan `20261212000003_public_reporter_name.sql` di Supabase hosting | Layar staf memakai data nyata |
| Yoseffino | Jalankan migrasi baru di Supabase dan uji `sum_ai_cost_since` serta RLS `ai_corrections` | R12 di register risiko |
| Yoseffino (bila Could disetujui) | Implementasi Supabase untuk `HotspotSource` (`ST_ClusterDBSCAN` + waktu SELESAI dari `status_events`), job terjadwal yang memanggil `summariseHotspotsUseCase` dan menyimpan hasilnya | FR-62, FR-63 |
| Yoseffino (bila Could disetujui) | Route `GET /api/staff/jadwal/saran` yang mengisi `suggestScheduleUseCase` dari penilaian dan jadwal; persetujuan menyimpan jadwal dengan `from_ai_suggestion = true` | FR-64 |
| Afif | Tambahkan frame video sebagai foto biasa bila ada slot (keputusan di `frontend-needs.md` bagian 2) | Foto nyata untuk AI |
| Afif | Ganti aksi mock prioritas dan pisahkan dengan endpoint asli; tambahkan tombol "Gabungkan" dan "Bukan duplikat" di badge kemungkinan duplikat; isi riwayat dari `GET /api/staff/kasus/{id}/koreksi` | FR-44, FR-65 |
| Afif (bila Could disetujui) | Layar saran jadwal (rencana + penjelasan ditandai "saran AI") dan tampilan titik rawan | FR-63, FR-64 |

## Menambah fitur AI

1. Buat `src/infrastructure/ai/features/<fitur>.ts` berisi skema Zod (`zod/v4`), system prompt, dan pembentuk teks fakta.
2. Tambah method di `AiService`, fallback kode di `StubAiService`, dan implementasi di `ClaudeAiService` lewat `callStructured`.
3. Uji dengan `FakeLlm` (`tests/helpers/fake-llm.ts`): jawaban benar, jawaban rusak, dan angka karangan.
