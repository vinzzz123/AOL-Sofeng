-- LaporRW Tahap 1: Skema inti database, PostGIS, ID generator, dan audit log
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS postgis;

SET search_path = public, extensions;

CREATE SEQUENCE IF NOT EXISTS public.kasus_seq START 1;
CREATE SEQUENCE IF NOT EXISTS public.laporan_seq START 1;

CREATE OR REPLACE FUNCTION public.generate_kasus_id()
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_seq bigint;
BEGIN
  v_seq := nextval('public.kasus_seq');
  IF v_seq < 10000 THEN
    RETURN 'KS-' || lpad(v_seq::text, 4, '0');
  END IF;
  RETURN 'KS-' || v_seq::text;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_laporan_id()
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  v_seq bigint;
BEGIN
  v_seq := nextval('public.laporan_seq');
  IF v_seq < 10000 THEN
    RETURN 'LP-' || lpad(v_seq::text, 4, '0');
  END IF;
  RETURN 'LP-' || v_seq::text;
END;
$$;

CREATE OR REPLACE FUNCTION public.assign_kasus_id_trigger()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.id IS NULL OR btrim(NEW.id) = '' THEN
    NEW.id := public.generate_kasus_id();
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.assign_laporan_id_trigger()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.id IS NULL OR btrim(NEW.id) = '' THEN
    NEW.id := public.generate_laporan_id();
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_kasus_location()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
BEGIN
  NEW.location := ST_SetSRID(ST_MakePoint(NEW.lng, NEW.lat), 4326)::geography;
  RETURN NEW;
END;
$$;

-- Tabel profil pengguna (dipasangkan dengan auth.users)
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone text UNIQUE,
  email text UNIQUE,
  display_name text NOT NULL DEFAULT 'Warga',
  role text NOT NULL CHECK (role IN ('warga', 'petugas', 'koordinator')),
  consent_accepted_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_contact_required CHECK (phone IS NOT NULL OR email IS NOT NULL)
);

-- Tabel kasus kerusakan fisik di lapangan (contoh ID: KS-0001)
CREATE TABLE IF NOT EXISTS public.kasus (
  id text PRIMARY KEY,
  damage_type text NOT NULL CHECK (
    damage_type IN (
      'jalan_rusak',
      'lampu_mati',
      'saluran_tersumbat',
      'sampah_menumpuk',
      'pohon_tumbang',
      'fasilitas_rusak',
      'lainnya'
    )
  ),
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  location geography(Point, 4326) NOT NULL,
  address_hint text,
  status text NOT NULL DEFAULT 'DILAPORKAN' CHECK (
    status IN (
      'DILAPORKAN',
      'MENUNGGU_VERIFIKASI',
      'TERVERIFIKASI',
      'DITOLAK',
      'DALAM_PENILAIAN',
      'DIJADWALKAN',
      'DIKERJAKAN',
      'SELESAI'
    )
  ),
  priority_score integer NOT NULL DEFAULT 0 CHECK (priority_score BETWEEN 0 AND 100),
  priority_label text NOT NULL DEFAULT 'P4' CHECK (priority_label IN ('P1', 'P2', 'P3', 'P4')),
  priority_reason text NOT NULL DEFAULT 'Menunggu analisis prioritas',
  priority_source text NOT NULL DEFAULT 'baseline' CHECK (priority_source IN ('ai', 'baseline', 'manual')),
  priority_locked_manual boolean NOT NULL DEFAULT false,
  severity smallint CHECK (severity BETWEEN 1 AND 4),
  distinct_reporters integer NOT NULL DEFAULT 1 CHECK (distinct_reporters >= 0),
  possible_duplicate_of text REFERENCES public.kasus(id) ON DELETE SET NULL,
  duplicate_flag text NOT NULL DEFAULT 'none' CHECK (duplicate_flag IN ('none', 'possible_duplicate', 'merged')),
  assigned_verifier_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  assigned_estimator_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  rejected_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Tabel laporan individual warga (contoh ID: LP-0001)
CREATE TABLE IF NOT EXISTS public.laporan (
  id text PRIMARY KEY,
  kasus_id text NOT NULL REFERENCES public.kasus(id) ON DELETE RESTRICT,
  reporter_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  damage_type text NOT NULL CHECK (
    damage_type IN (
      'jalan_rusak',
      'lampu_mati',
      'saluran_tersumbat',
      'sampah_menumpuk',
      'pohon_tumbang',
      'fasilitas_rusak',
      'lainnya'
    )
  ),
  description text NOT NULL CHECK (char_length(btrim(description)) > 0),
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  ai_similarity_score double precision CHECK (ai_similarity_score IS NULL OR (ai_similarity_score >= 0 AND ai_similarity_score <= 1)),
  ai_similarity_reason text,
  merged_from_kasus_id text REFERENCES public.kasus(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Tabel bukti foto/video tiap tahap (EXIF sudah dihapus sebelum disimpan)
CREATE TABLE IF NOT EXISTS public.bukti (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kasus_id text NOT NULL REFERENCES public.kasus(id) ON DELETE CASCADE,
  laporan_id text REFERENCES public.laporan(id) ON DELETE SET NULL,
  stage text NOT NULL CHECK (stage IN ('laporan', 'verifikasi', 'selesai')),
  media_kind text NOT NULL CHECK (media_kind IN ('photo', 'video')),
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'video/mp4')),
  storage_path text NOT NULL UNIQUE,
  size_bytes integer NOT NULL CHECK (size_bytes > 0),
  duration_seconds double precision CHECK (duration_seconds IS NULL OR (duration_seconds > 0 AND duration_seconds <= 30)),
  exif_stripped boolean NOT NULL DEFAULT false,
  hidden_by_boss boolean NOT NULL DEFAULT false,
  hidden_reason text,
  uploaded_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Tabel hasil verifikasi lapangan oleh petugas
CREATE TABLE IF NOT EXISTS public.verifikasi (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kasus_id text NOT NULL UNIQUE REFERENCES public.kasus(id) ON DELETE CASCADE,
  petugas_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  arrived_lat double precision NOT NULL CHECK (arrived_lat BETWEEN -90 AND 90),
  arrived_lng double precision NOT NULL CHECK (arrived_lng BETWEEN -180 AND 180),
  distance_meters double precision NOT NULL CHECK (distance_meters >= 0),
  gps_warning_flag boolean NOT NULL DEFAULT false,
  severity smallint CHECK (severity BETWEEN 1 AND 4),
  estimated_duration_hours numeric(6,2) CHECK (estimated_duration_hours IS NULL OR estimated_duration_hours > 0),
  is_valid boolean NOT NULL,
  rejected_reason text,
  notes text,
  verified_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT verifikasi_reject_reason_check CHECK (
    is_valid OR (rejected_reason IS NOT NULL AND char_length(btrim(rejected_reason)) > 0)
  ),
  CONSTRAINT verifikasi_valid_fields_check CHECK (
    NOT is_valid OR (severity IS NOT NULL AND estimated_duration_hours IS NOT NULL)
  )
);

-- Tabel penilaian teknis & estimasi biaya (biaya khusus staf, FR-24)
CREATE TABLE IF NOT EXISTS public.penilaian (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kasus_id text NOT NULL UNIQUE REFERENCES public.kasus(id) ON DELETE CASCADE,
  petugas_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  estimated_duration_hours numeric(6,2) NOT NULL CHECK (estimated_duration_hours > 0),
  estimated_cost_idr bigint NOT NULL CHECK (estimated_cost_idr >= 0),
  materials_needed text NOT NULL,
  crew_size_needed smallint NOT NULL CHECK (crew_size_needed BETWEEN 1 AND 2),
  notes text,
  actual_duration_hours numeric(6,2) CHECK (actual_duration_hours IS NULL OR actual_duration_hours > 0),
  actual_cost_idr bigint CHECK (actual_cost_idr IS NULL OR actual_cost_idr >= 0),
  assessed_at timestamptz NOT NULL DEFAULT now()
);

-- Tabel jadwal perbaikan (FR-43)
CREATE TABLE IF NOT EXISTS public.jadwal (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kasus_id text NOT NULL UNIQUE REFERENCES public.kasus(id) ON DELETE CASCADE,
  scheduled_start timestamptz NOT NULL,
  scheduled_end timestamptz NOT NULL,
  from_ai_suggestion boolean NOT NULL DEFAULT false,
  approved_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT jadwal_time_order_check CHECK (scheduled_end > scheduled_start)
);

-- Join table petugas per jadwal untuk mendukung tugas 1 atau 2 orang (FR-43)
CREATE TABLE IF NOT EXISTS public.jadwal_petugas (
  jadwal_id uuid NOT NULL REFERENCES public.jadwal(id) ON DELETE CASCADE,
  petugas_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  PRIMARY KEY (jadwal_id, petugas_id)
);

-- Audit log perubahan status kasus (NFR-08)
CREATE TABLE IF NOT EXISTS public.status_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kasus_id text NOT NULL REFERENCES public.kasus(id) ON DELETE CASCADE,
  from_status text CHECK (
    from_status IS NULL OR from_status IN (
      'DILAPORKAN',
      'MENUNGGU_VERIFIKASI',
      'TERVERIFIKASI',
      'DITOLAK',
      'DALAM_PENILAIAN',
      'DIJADWALKAN',
      'DIKERJAKAN',
      'SELESAI'
    )
  ),
  to_status text NOT NULL CHECK (
    to_status IN (
      'DILAPORKAN',
      'MENUNGGU_VERIFIKASI',
      'TERVERIFIKASI',
      'DITOLAK',
      'DALAM_PENILAIAN',
      'DIJADWALKAN',
      'DIKERJAKAN',
      'SELESAI'
    )
  ),
  actor_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  actor_role text NOT NULL CHECK (actor_role IN ('warga', 'petugas', 'koordinator', 'system')),
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Log pemanggilan AI tanpa data pribadi maupun foto (FR-66)
CREATE TABLE IF NOT EXISTS public.ai_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  feature text NOT NULL CHECK (feature IN ('urgency', 'duplicate', 'hotspot', 'schedule')),
  kasus_id text REFERENCES public.kasus(id) ON DELETE SET NULL,
  laporan_id text REFERENCES public.laporan(id) ON DELETE SET NULL,
  model text NOT NULL,
  latency_ms integer NOT NULL CHECK (latency_ms >= 0),
  input_tokens integer NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens integer NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  estimated_cost_usd numeric(10,6) NOT NULL DEFAULT 0 CHECK (estimated_cost_usd >= 0),
  valid boolean NOT NULL,
  used_fallback boolean NOT NULL DEFAULT false,
  error_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Tabel persisten untuk rate limit laporan harian dan request OTP (FR-05, NFR-05)
CREATE TABLE IF NOT EXISTS public.rate_limit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope text NOT NULL CHECK (scope IN ('report_daily', 'otp_request')),
  subject_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Triggers
DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_kasus_id ON public.kasus;
CREATE TRIGGER trg_kasus_id
  BEFORE INSERT ON public.kasus
  FOR EACH ROW EXECUTE FUNCTION public.assign_kasus_id_trigger();

DROP TRIGGER IF EXISTS trg_kasus_location ON public.kasus;
CREATE TRIGGER trg_kasus_location
  BEFORE INSERT OR UPDATE OF lat, lng ON public.kasus
  FOR EACH ROW EXECUTE FUNCTION public.sync_kasus_location();

DROP TRIGGER IF EXISTS trg_kasus_updated_at ON public.kasus;
CREATE TRIGGER trg_kasus_updated_at
  BEFORE UPDATE ON public.kasus
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_laporan_id ON public.laporan;
CREATE TRIGGER trg_laporan_id
  BEFORE INSERT ON public.laporan
  FOR EACH ROW EXECUTE FUNCTION public.assign_laporan_id_trigger();

DROP TRIGGER IF EXISTS trg_jadwal_updated_at ON public.jadwal;
CREATE TRIGGER trg_jadwal_updated_at
  BEFORE UPDATE ON public.jadwal
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Indexes
CREATE INDEX IF NOT EXISTS idx_kasus_location_gist ON public.kasus USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_kasus_status_priority ON public.kasus (status, priority_score DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_kasus_damage_status ON public.kasus (damage_type, status);
CREATE INDEX IF NOT EXISTS idx_laporan_kasus ON public.laporan (kasus_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_laporan_reporter ON public.laporan (reporter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bukti_kasus_stage ON public.bukti (kasus_id, stage) WHERE NOT hidden_by_boss;
CREATE INDEX IF NOT EXISTS idx_status_events_kasus ON public.status_events (kasus_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_ai_runs_feature_created ON public.ai_runs (feature, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rate_limit_lookup ON public.rate_limit_events (scope, subject_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_jadwal_petugas_worker ON public.jadwal_petugas (petugas_id);
