# Bab Arsitektur dan UML

Bab laporan AOL (LO2) yang ditulis Vincent. Diagram memakai Mermaid, yang tampil langsung di GitHub dan Notion (blok kode `mermaid`). Isi awalnya ditulis mengikuti branch `feat/ai-service`; sejak 19 Desember 2026 disesuaikan dengan `main` (rilis `v1.0.0`), termasuk ERD di bagian 10.

Versi gambar (PNG) dari empat diagram untuk laporan dan proposal ada di [`docs/gambar/`](../gambar/): [alur penanganan laporan](../gambar/alur-penanganan-laporan.png), [arsitektur berlapis](../gambar/arsitektur-berlapis.png), [use case](../gambar/use-case.png), dan [aktivitas dengan swimlane](../gambar/aktivitas-swimlane.png).

## 1. Gambaran sistem

LaporRW membawa kerusakan fasilitas lingkungan dari laporan warga melalui verifikasi, penilaian, dan penjadwalan sampai selesai diperbaiki, dengan setiap tahap terlihat publik. Ukurannya satu RW: satu koordinator, dua petugas, dan warga. AI membantu dua hal inti: menilai urgensi dan mengenali laporan duplikat. AI hanya mengusulkan; kode dan manusia yang memutuskan.

| Bagian | Teknologi |
| --- | --- |
| Aplikasi web | Next.js 16 (App Router) + TypeScript, Tailwind CSS + shadcn/ui, React Hook Form + Zod |
| Data | Supabase: Postgres dengan PostGIS, Auth (OTP nomor HP dan akun staf), Storage, Row-Level Security |
| Peta | Leaflet + react-leaflet dengan OpenStreetMap |
| AI | Claude Opus 5.5 lewat SDK resmi TypeScript, hanya dari server |
| Kualitas | Vitest, GitHub Actions (lint, typecheck, test, build), pull request di GitHub |
| Deploy | Vercel |

## 2. Lapisan

Dependensi hanya mengarah ke dalam. Lapisan aplikasi dan domain bergantung pada antarmuka (port), sehingga uji memakai tiruan dan implementasi bisa diganti.

```mermaid
flowchart TB
  subgraph P[Presentasi - src/app, src/components]
    Pages[Halaman Warga, Publik, Petugas, Koordinator]
    Routes[Route API]
  end
  subgraph A[Aplikasi - src/application]
    UC[submitReport, verifyUpload, koreksi koordinator,<br/>alur staf]
  end
  subgraph D[Domain - src/domain, tanpa framework]
    Rules[Aturan status, jarak, media, rumus urgensi,<br/>tabel duplikat, pemeriksa angka, aturan jadwal]
  end
  subgraph I[Infrastruktur - src/infrastructure]
    Repo[Repositori Supabase dan di memori]
    AiImpl[AiService: ClaudeAiService dan StubAiService]
    Store[Storage, rate limiter, batas biaya]
  end
  Ports[[Port: KasusRepository, AiRunRepository,<br/>AiCorrectionRepository, AiService]]
  Pages --> Routes --> UC --> Rules
  UC --> Ports
  Repo -.->|mengimplementasikan| Ports
  AiImpl -.->|mengimplementasikan| Ports
  AiImpl --> Rules
```

| Lapisan | Isi utama |
| --- | --- |
| Domain | `status.ts` (siapa boleh memindah status), `geo.ts` (wilayah layanan, jarak 100 m), `media.ts`, `urgency.ts` (rumus FR-60), `duplicate-verdict.ts` (tabel FR-61), `number-check.ts`, `schedule.ts` (aturan FR-43) |
| Aplikasi | Use case laporan, unggahan, autentikasi, koreksi koordinator, alur staf |
| Infrastruktur | Repositori Supabase (fungsi PostGIS dan RPC), repositori di memori untuk uji, `ClaudeAiService`, adapter SDK Anthropic, sumber foto bertanda tangan, penjaga biaya harian |
| Presentasi | Halaman mobile-first dan route API; setiap route memvalidasi input dengan Zod di batas sistem |

## 3. Arsitektur AI

```mermaid
flowchart LR
  Hook[Hook setelah laporan tersimpan,<br/>berjalan lewat after] --> Svc{createAiService}
  Svc -->|ada ANTHROPIC_API_KEY| Claude[ClaudeAiService]
  Svc -->|tidak ada kunci| Stub[StubAiService:<br/>rumus dan aturan kode]
  Claude --> Budget[DailySpendingGuard:<br/>sum_ai_cost_since]
  Claude --> Img[Foto: URL bertanda tangan 120 detik]
  Claude --> LLM[AnthropicStructuredLlm:<br/>skema Zod, effort low, timeout 30 s, 1 ulang]
  Claude --> Check[Validasi Zod, tabel keputusan,<br/>pemeriksa angka dan ID]
  Claude -->|jawaban tidak sah, galat, atau biaya habis| Stub
```

- **Satu layanan, satu antarmuka.** `AiService` punya dua fungsi: `scoreUrgency` dan `checkDuplicate`. Setiap fitur punya satu file prompt dan skema di `src/infrastructure/ai/features/`.
- **AI hanya mengisi kolom.** Untuk urgensi AI memberi `danger` 0-100, `severity_guess` 1-4, dan `reason`; skor dihitung kode. Untuk duplikat AI memberi `same`/`unclear`/`different`, keyakinan, dan ID kandidat; tabel keputusan di domain yang menentukan tautan.
- **Fallback di setiap jalur.** Teks bukan JSON, skema tidak cocok, penolakan model, jawaban terpotong, ID karangan, batas waktu, galat jaringan, dan biaya habis semuanya jatuh ke hasil kode dengan `errorCode` yang dicatat di `ai_runs`.
- **Tanpa status di server.** Batas biaya dihitung dari tabel `ai_runs` di database; foto diambil model langsung dari Storage lewat URL bertanda tangan, tidak dibuffer di server.

## 4. Deploy

```mermaid
flowchart LR
  Browser[Browser warga dan staf] -->|HTTPS| Vercel[Vercel: Next.js,<br/>halaman dan route API]
  Browser -->|unggah langsung lewat URL bertanda tangan| Storage[(Supabase Storage)]
  Vercel --> DB[(Supabase Postgres + PostGIS,<br/>RLS per peran)]
  Vercel --> Auth[Supabase Auth:<br/>OTP dan akun staf]
  Vercel -->|hanya server, kunci di env| Anthropic[Claude API]
  Anthropic -->|ambil foto lewat URL 120 detik| Storage
```

## 5. Diagram use case

Mermaid tidak punya diagram use case khusus, jadi aktor dan use case digambar sebagai flowchart.

```mermaid
flowchart LR
  Publik[Publik]
  Warga[Warga]
  Petugas[Petugas]
  Koordinator[Koordinator]
  Claude[[Claude API]]
  subgraph LaporRW
    U1([Lihat daftar, detail, timeline, peta])
    U2([Login OTP dan setuju privasi])
    U3([Kirim laporan dengan foto dan lokasi])
    U4([Lihat laporan saya])
    U5([Verifikasi di lokasi])
    U6([Isi penilaian])
    U7([Mulai dan selesai perbaikan])
    U8([Tugaskan petugas])
    U9([Jadwalkan perbaikan])
    U10([Koreksi saran AI: prioritas, gabung, pisah])
    U11([Hitung prioritas])
    U12([Periksa duplikat])
  end
  Publik --- U1
  Warga --- U1
  Warga --- U2 & U3 & U4
  Petugas --- U5 & U6 & U7
  Koordinator --- U8 & U9 & U10
  U3 -.->|include| U12
  U12 -.->|include| U11
  U5 -.->|include| U11
  U11 --- Claude
  U12 --- Claude
```

## 6. Diagram aktivitas (dengan swimlane)

```mermaid
flowchart TB
  subgraph W[Warga]
    a1[Isi laporan: jenis, foto, titik peta]
  end
  subgraph S[Sistem]
    s1[Simpan Kasus dan Laporan,<br/>status DILAPORKAN, skor baseline]
    s2{Ada kasus aktif<br/>dalam 50 m?}
    s5[Hitung ulang prioritas]
  end
  subgraph AIL[AI Claude]
    ai1[Bandingkan dengan kandidat]
    ai2[Nilai bahaya]
  end
  subgraph K[Koordinator]
    k1[Lihat antrean prioritas]
    k2[Tugaskan verifikasi]
    k3[Tugaskan penilaian]
    k4[Jadwalkan]
  end
  subgraph PT[Petugas]
    p1{Kerusakan valid?}
    p2[Isi penilaian]
    p3[Mulai lalu Selesai<br/>dengan foto sesudah]
  end
  a1 --> s1 --> s2
  s2 -->|ya| ai1
  ai1 -->|tabel keputusan| ai2
  s2 -->|tidak| ai2
  ai2 --> k1 --> k2 --> p1
  p1 -->|tidak| x[DITOLAK dengan alasan]
  p1 -->|ya, keparahan 1 sampai 4| s5
  s5 --> k3 --> p2 --> k4 --> p3 --> done[SELESAI, tampil di timeline publik]
```

## 7. Diagram status kasus

Mengikuti tabel `STATUS_TRANSITIONS` di `src/domain/status.ts`. Selain itu, kasus yang semua laporannya digabung ke kasus lain otomatis menjadi DITOLAK dengan catatan "Digabung ke KS-...".

```mermaid
stateDiagram-v2
  [*] --> DILAPORKAN: warga mengirim laporan
  DILAPORKAN --> MENUNGGU_VERIFIKASI: koordinator menugaskan
  DILAPORKAN --> DITOLAK: koordinator, wajib alasan
  MENUNGGU_VERIFIKASI --> TERVERIFIKASI: petugas
  MENUNGGU_VERIFIKASI --> DITOLAK: petugas atau koordinator, wajib alasan
  TERVERIFIKASI --> DALAM_PENILAIAN: koordinator
  TERVERIFIKASI --> DITOLAK: koordinator, wajib alasan
  DALAM_PENILAIAN --> DIJADWALKAN: koordinator
  DALAM_PENILAIAN --> DITOLAK: koordinator, wajib alasan
  DIJADWALKAN --> DIKERJAKAN: petugas menekan Mulai
  DIJADWALKAN --> DITOLAK: koordinator, wajib alasan
  DIKERJAKAN --> SELESAI: petugas menekan Selesai dengan foto
  DITOLAK --> DILAPORKAN: koordinator membuka lagi, wajib alasan
  SELESAI --> [*]
```

## 8. Diagram sequence: penautan laporan duplikat

```mermaid
sequenceDiagram
  autonumber
  actor W as Warga
  participant R as POST /api/laporan
  participant U as submitReportUseCase
  participant DB as Supabase (Postgres + PostGIS)
  participant H as Hook AI (after)
  participant S as ClaudeAiService
  participant C as Claude API
  W->>R: laporan + token foto
  R->>U: validasi input, batas 5 laporan per hari
  U->>DB: simpan Kasus, Laporan, Bukti, StatusEvent (skor baseline)
  U-->>W: 201 laporanId, kasusId, aiPending true
  R->>H: after(triggerAiAfterReportSaved)
  H->>DB: find_active_kasus_near (50 m, jenis mirip)
  alt tidak ada kandidat
    H->>H: kasus baru, tanpa panggilan AI
  else ada kandidat
    H->>S: checkDuplicate (laporan baru, maks 5 kandidat)
    S->>DB: sum_ai_cost_since (batas biaya harian)
    S->>C: foto (URL) + teks + skema jawaban
    C-->>S: answer, confidence, matched_kasus_id, reason
    S->>S: validasi Zod, lalu tabel keputusan
    S-->>H: merge, possible, atau new
    alt merge (same, keyakinan tinggi)
      H->>DB: link_laporan_to_kasus (hitung ulang pelapor berbeda)
    else possible
      H->>DB: tandai kemungkinan duplikat untuk koordinator
    end
    H->>DB: ai_runs (fitur, model, token, biaya, tanpa data pribadi)
  end
  H->>S: scoreUrgency (kasus akhir)
  S->>C: bahaya dan tebakan keparahan
  S-->>H: skor dari rumus kode + alasan yang lolos pemeriksa angka
  H->>DB: set_kasus_priority (tidak menimpa prioritas manual)
```

## 9. Diagram kelas

```mermaid
classDiagram
  class Kasus {
    id
    damageType
    status
    priorityScore
    priorityLabel
    prioritySource
    priorityLockedManual
    severity
    distinctReporters
    possibleDuplicateOf
  }
  class Laporan {
    id
    reporterId
    description
    lat
    lng
    aiSimilarityScore
  }
  class Bukti {
    stage
    mediaKind
    storagePath
    exifStripped
    hiddenByBoss
  }
  class User {
    id
    role
    phone
    consentAcceptedAt
  }
  class Verifikasi {
    severity
    distanceMeters
    gpsWarningFlag
  }
  class Penilaian {
    estimatedDurationHours
    estimatedCostIdr
    crewSizeNeeded
  }
  class Jadwal {
    scheduledStart
    scheduledEnd
    fromAiSuggestion
  }
  class StatusEvent {
    fromStatus
    toStatus
    actorRole
    note
  }
  class AiRun {
    feature
    model
    estimatedCostUsd
    valid
    usedFallback
    errorCode
  }
  class AiCorrection {
    kind
    reason
    before
    after
  }
  class AiService {
    <<interface>>
    scoreUrgency()
    checkDuplicate()
  }
  class StructuredLlm {
    <<interface>>
    generate()
  }
  Kasus "1" --> "1..*" Laporan
  Kasus "1" --> "*" Bukti
  User "1" --> "*" Laporan : melapor
  Kasus "1" --> "0..1" Verifikasi
  Kasus "1" --> "0..1" Penilaian
  Kasus "1" --> "0..1" Jadwal
  Jadwal "*" --> "1..2" User : petugas
  Kasus "1" --> "*" StatusEvent
  Kasus "1" --> "*" AiRun
  Kasus "1" --> "*" AiCorrection
  AiService <|.. ClaudeAiService
  AiService <|.. StubAiService
  ClaudeAiService --> StubAiService : fallback
  ClaudeAiService --> StructuredLlm
  StructuredLlm <|.. AnthropicStructuredLlm
```

## 10. Desain basis data (ERD)

Diturunkan dari migrasi `supabase/migrations/` (12 tabel di skema `public`, Postgres + PostGIS). Hanya kolom kunci dan kolom penting yang ditampilkan; daftar lengkap ada di `20261211000001_initial_schema.sql` dan `20261212000001_ai_corrections_and_cost.sql`. Publik tidak membaca tabel ini langsung, melainkan view `public_*_summary` yang menyembunyikan data pribadi (nama pelapor menjadi "Warga").

```mermaid
erDiagram
  USERS ||--o{ LAPORAN : "membuat (reporter_id)"
  USERS ||--o{ BUKTI : "mengunggah (uploaded_by)"
  USERS ||--o{ VERIFIKASI : "memverifikasi (petugas_id)"
  USERS ||--o{ PENILAIAN : "menilai (petugas_id)"
  USERS ||--o{ JADWAL : "menyetujui (approved_by)"
  USERS ||--o{ JADWAL_PETUGAS : "ditugaskan"
  USERS ||--o{ STATUS_EVENTS : "aktor (actor_id)"
  USERS ||--o{ AI_CORRECTIONS : "mengoreksi (actor_id)"
  USERS |o--o{ KASUS : "verifikator / penilai"
  KASUS ||--|{ LAPORAN : "menampung"
  KASUS ||--o{ BUKTI : "punya"
  LAPORAN |o--o{ BUKTI : "dilampiri"
  KASUS ||--o| VERIFIKASI : "diverifikasi sekali"
  KASUS ||--o| PENILAIAN : "dinilai sekali"
  KASUS ||--o| JADWAL : "dijadwalkan sekali"
  JADWAL ||--|{ JADWAL_PETUGAS : "tim"
  KASUS ||--o{ STATUS_EVENTS : "riwayat"
  KASUS |o--o{ AI_RUNS : "dianalisis"
  LAPORAN |o--o{ AI_RUNS : "dianalisis"
  KASUS ||--o{ AI_CORRECTIONS : "dikoreksi"
  KASUS |o--o{ KASUS : "kemungkinan duplikat dari"

  USERS {
    uuid id PK "FK ke auth.users"
    text phone UK
    text email UK
    text display_name
    text role "warga | petugas | koordinator"
    timestamptz consent_accepted_at
    boolean is_active
  }
  KASUS {
    text id PK "KS-0001"
    text damage_type
    geography location "PostGIS Point 4326"
    text status "8 status, DILAPORKAN..SELESAI"
    int priority_score "0-100"
    text priority_label "P1-P4"
    text priority_source "ai | baseline | manual"
    boolean priority_locked_manual
    int distinct_reporters
    text possible_duplicate_of FK
    text duplicate_flag
    uuid assigned_verifier_id FK
    uuid assigned_estimator_id FK
  }
  LAPORAN {
    text id PK
    text kasus_id FK
    uuid reporter_id FK
    text damage_type
    text description
    float ai_similarity_score
    text merged_from_kasus_id FK
  }
  BUKTI {
    uuid id PK
    text kasus_id FK
    text laporan_id FK
    text stage "laporan | verifikasi | selesai"
    text media_kind "photo | video"
    text storage_path UK
    boolean exif_stripped
    uuid uploaded_by FK
  }
  VERIFIKASI {
    uuid id PK
    text kasus_id FK,UK
    uuid petugas_id FK
    float distance_meters
    boolean gps_warning_flag
    smallint severity "1-4"
    boolean is_valid
    text rejected_reason
  }
  PENILAIAN {
    uuid id PK
    text kasus_id FK,UK
    uuid petugas_id FK
    numeric estimated_duration_hours
    bigint estimated_cost_idr
    text materials_needed
    smallint crew_size_needed "1-2"
  }
  JADWAL {
    uuid id PK
    text kasus_id FK,UK
    timestamptz scheduled_start
    timestamptz scheduled_end
    boolean from_ai_suggestion
    uuid approved_by FK
  }
  JADWAL_PETUGAS {
    uuid jadwal_id PK,FK
    uuid petugas_id PK,FK
  }
  STATUS_EVENTS {
    uuid id PK
    text kasus_id FK
    text from_status
    text to_status
    uuid actor_id FK
    text actor_role "termasuk system"
  }
  AI_RUNS {
    uuid id PK
    text feature "urgency | duplicate"
    text kasus_id FK
    text laporan_id FK
    text model
    numeric estimated_cost_usd
    boolean valid
    boolean used_fallback
  }
  AI_CORRECTIONS {
    uuid id PK
    text kind "priority_override | duplicate_merged | ..."
    text kasus_id FK
    text laporan_id FK
    text target_kasus_id FK
    uuid actor_id FK
    text reason
  }
  RATE_LIMIT_EVENTS {
    uuid id PK
    text scope "report_daily | otp_request"
    text subject_key
  }
```

Catatan desain:

- **Satu kasus, banyak laporan.** Laporan duplikat ditautkan ke kasus yang sama, sehingga petugas datang sekali dan `distinct_reporters` menunjukkan berapa warga yang melapor.
- **Satu verifikasi, satu penilaian, satu jadwal per kasus** (`kasus_id` UNIQUE). Tim perbaikan disimpan di `jadwal_petugas` (banyak-ke-banyak).
- **Jejak audit:** setiap perpindahan status masuk `status_events`, setiap koreksi atas hasil AI masuk `ai_corrections` beserta alasannya, dan setiap panggilan AI masuk `ai_runs` beserta biayanya (dasar batas biaya harian).
- `rate_limit_events` menyimpan batas laporan harian dan permintaan OTP di database, bukan di memori server, agar aplikasi bisa berjalan di banyak instance.

## 11. Keputusan arsitektur utama

| Keputusan | Alasan | Yang dilepas |
| --- | --- | --- |
| Aplikasi web, bukan aplikasi mobile | Satu minggu; dosen membuka tautan | Fitur kamera native |
| Claude hanya dari server, jawaban terstruktur, fallback kode | Kunci tetap rahasia; jawaban bisa diperiksa; aplikasi tetap jalan saat AI mati | Pemanggilan AI dari browser |
| AI hanya mengusulkan; kode dan manusia memutuskan | Bisa diuji, membatasi dampak salah AI dan prompt injection, posisi etis yang jelas | Penanganan otomatis penuh |
| Laporan ditautkan ke Kasus (banyak laporan, satu kerusakan) | Petugas datang sekali; jumlah pelapor terlihat | Laporan berdiri sendiri |
| Unggah langsung dari browser ke Storage; foto dikodekan ulang di browser (EXIF hilang) | File besar tidak lewat server | Metadata video tetap ada |
| Batas biaya dan log AI di database | Server tanpa status, bisa banyak instance | Cache di memori |
| Fitur Could (saran jadwal, ringkasan titik rawan) dibatalkan pada review Hari 4; kodenya dihapus 19 Desember 2026 | Risiko menambah fitur menjelang tenggat terlalu besar | Saran jadwal dan ringkasan titik rawan |

## 12. Utang teknis yang diketahui

- `src/infrastructure/repositories/supabase-kasus-repository.ts` (889 baris), `in-memory-kasus-repository.ts` (750 baris), dan `src/domain/media.ts` (543 baris) melewati batas sekitar 400 baris per file. Usulan: pecah per agregat (kasus, laporan, publik, pengguna, AI).
- Hook AI berjalan di `after()` yang best-effort; belum ada antrean job yang menjamin hitung ulang.
