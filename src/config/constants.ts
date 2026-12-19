export const DAMAGE_TYPES = [
  'jalan_rusak',
  'lampu_mati',
  'saluran_tersumbat',
  'sampah_menumpuk',
  'pohon_tumbang',
  'fasilitas_rusak',
  'lainnya',
] as const;

export type DamageType = (typeof DAMAGE_TYPES)[number];

export const DAMAGE_TYPE_LABELS: Record<DamageType, string> = {
  jalan_rusak: 'Jalan rusak/berlubang',
  lampu_mati: 'Lampu jalan mati',
  saluran_tersumbat: 'Saluran air/got tersumbat',
  sampah_menumpuk: 'Sampah menumpuk',
  pohon_tumbang: 'Pohon tumbang/membahayakan',
  fasilitas_rusak: 'Fasilitas umum rusak',
  lainnya: 'Lainnya',
};

export const DAMAGE_TYPE_BASELINE_DANGER: Record<DamageType, number> = {
  pohon_tumbang: 85,
  jalan_rusak: 70,
  saluran_tersumbat: 65,
  lampu_mati: 60,
  fasilitas_rusak: 50,
  sampah_menumpuk: 40,
  lainnya: 35,
};

export const SIMILAR_DAMAGE_GROUPS: Record<DamageType, readonly DamageType[]> = {
  jalan_rusak: ['jalan_rusak', 'fasilitas_rusak', 'lainnya'],
  lampu_mati: ['lampu_mati', 'fasilitas_rusak', 'lainnya'],
  saluran_tersumbat: ['saluran_tersumbat', 'sampah_menumpuk', 'lainnya'],
  sampah_menumpuk: ['sampah_menumpuk', 'saluran_tersumbat', 'lainnya'],
  pohon_tumbang: ['pohon_tumbang', 'lampu_mati', 'lainnya'],
  fasilitas_rusak: ['fasilitas_rusak', 'jalan_rusak', 'lampu_mati', 'lainnya'],
  lainnya: DAMAGE_TYPES,
};

export const SEVERITY_SCALE = {
  1: { label: 'Rendah', description: 'Gangguan ringan, tidak membahayakan keselamatan' },
  2: { label: 'Sedang', description: 'Mengganggu aktivitas warga, perlu perbaikan terjadwal' },
  3: { label: 'Tinggi', description: 'Berisiko kecelakaan atau kerusakan meluas' },
  4: { label: 'Kritis', description: 'Membahayakan keselamatan jiwa atau akses utama terputus' },
} as const;

export const UPLOAD_LIMITS = {
  minFiles: 1,
  maxFiles: 3,
  maxImageBytes: 5 * 1024 * 1024, // 5 MB
  maxVideoBytes: 50 * 1024 * 1024, // 50 MB
  maxVideoDurationSeconds: 30,
  allowedImageMimes: ['image/jpeg', 'image/png', 'image/webp'] as const,
  allowedVideoMimes: ['video/mp4'] as const,
  stagingBucket: 'laporan-staging',
  mediaBucket: 'laporan-media',
  signedUploadTokenTtlSeconds: 30 * 60, // 30 menit
} as const;

export const RATE_LIMITS = {
  reportsPerPhonePerDay: 5,
  reportWindowMs: 24 * 60 * 60 * 1000,
  otpRequestsPerPhoneWindow: 5,
  otpWindowMs: 15 * 60 * 1000,
  otpCooldownSeconds: 60,
} as const;

export interface ServiceAreaBounds {
  name: string;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

// shortcut: dummy bounding box sekitar Kemanggisan Jakarta Barat untuk demo (Q8), ganti ke poligon GeoJSON RW asli setelah wilayah RW demo ditetapkan
export const SERVICE_AREA_BOUNDS: ServiceAreaBounds = {
  name: 'RW 05 Kemanggisan (Demo)',
  minLat: -6.215,
  maxLat: -6.192,
  minLng: 106.77,
  maxLng: 106.795,
};

export const DUPLICATE_RADIUS_METERS = 50;
export const DUPLICATE_FALLBACK_RADIUS_METERS = 30;
export const DUPLICATE_MAX_CANDIDATES = 5;
export const DUPLICATE_CONFIDENCE_AUTO_MERGE = 0.8;
export const DUPLICATE_CONFIDENCE_POSSIBLE = 0.5;

export const GPS_VERIFICATION_WARNING_METERS = 100;

export const URGENCY_WEIGHTS = {
  severity: 0.4,
  danger: 0.25,
  reporters: 0.2,
  age: 0.15,
} as const;

export const URGENCY_THRESHOLDS = {
  P1: 75,
  P2: 50,
  P3: 25,
  P4: 0,
} as const;

export const URGENCY_REPORTER_CAP = 5;
export const URGENCY_AGE_CAP_DAYS = 14;

export const WORKING_HOURS = {
  timezone: 'Asia/Jakarta',
  startHour: 8,
  endHour: 17,
  workDays: [1, 2, 3, 4, 5, 6] as const,
} as const;

export const AI_CONFIG = {
  // Keputusan tim 2026-12-08: Claude Opus 5.5 dengan effort rendah. Ganti lewat env ANTHROPIC_MODEL
  // ke model yang lebih murah hanya setelah set akurasi menunjukkan hasilnya tetap layak.
  defaultModel: 'claude-opus-5-5',
  effort: 'low',
  // Panggilan berjalan di latar belakang (after()), jadi batas waktunya boleh longgar; satu kali ulang (FR-66)
  timeoutMs: 30_000,
  maxRetries: 1,
  maxOutputTokens: 4096,
  maxCandidates: DUPLICATE_MAX_CANDIDATES,
  reasonMaxChars: 200,
  candidateDescriptionMaxChars: 300,
  maxImagesPerKasus: 3,
  maxImagesPerCandidate: 1,
  signedImageUrlTtlSeconds: 120,
  // Batas biaya harian (zona Asia/Jakarta) untuk seluruh panggilan AI; override lewat env AI_DAILY_BUDGET_USD
  dailyBudgetUsd: 3,
} as const;

// Harga per 1 juta token (USD), dipakai untuk estimasi biaya di log ai_runs dan batas biaya harian.
// Model yang tidak ada di tabel memakai tarif tertinggi agar estimasi tidak pernah terlalu rendah.
export const AI_MODEL_PRICING_USD_PER_MTOK: Readonly<Record<string, { input: number; output: number }>> = {
  'claude-opus-5-5': { input: 4, output: 20 },
  'claude-opus-5': { input: 5, output: 25 },
  'claude-opus-4-8': { input: 5, output: 25 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-sonnet-5': { input: 2, output: 10 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
};

// Jawaban AI untuk duplikat memakai tingkat keyakinan kata; angka ini disimpan sebagai ai_similarity_score
export const DUPLICATE_CONFIDENCE_SCORES = {
  high: 0.9,
  medium: 0.65,
  low: 0.35,
} as const;

export const SCHEDULE_SUGGESTION = {
  horizonDays: 7,
  stepMinutes: 30,
} as const;

export const HOTSPOT_CONFIG = {
  clusterRadiusMeters: 50,
  minCasesPerHotspot: 2,
  quickReturnDays: 30,
  topN: 5,
  lookbackDays: 180,
} as const;

/**
 * Batas ukuran body JSON di setiap route API. Body terbesar yang sah (laporan dengan
 * deskripsi 2000 karakter dan token unggahan) jauh di bawah 64 KB; foto dan video tidak
 * lewat body JSON (diunggah langsung ke Storage). Batas ini menutup serangan kehabisan
 * memori lewat payload raksasa (mis. GHSA-mrhx-c7xc-m3w5 pada Zod) sebelum parsing.
 */
export const API_LIMITS = {
  maxJsonBodyBytes: 64 * 1024,
} as const;
