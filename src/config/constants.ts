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
  // shortcut: default model placeholder untuk AiService Vincent, override lewat env ANTHROPIC_MODEL bila perlu
  defaultModel: 'claude-sonnet-4-5',
  effort: 'low',
  timeoutMs: 20_000,
  maxRetries: 1,
  maxCandidates: DUPLICATE_MAX_CANDIDATES,
  reasonMaxChars: 200,
} as const;
