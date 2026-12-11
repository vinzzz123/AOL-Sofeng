-- LaporRW: log koreksi koordinator atas hasil AI (FR-44, FR-65, NFR-08) dan jumlah biaya AI untuk batas harian (FR-66)
--
-- Rollback (urutan terbalik):
--   DROP FUNCTION IF EXISTS public.sum_ai_cost_since(timestamptz);
--   DROP INDEX IF EXISTS public.idx_ai_runs_created;
--   DROP TABLE IF EXISTS public.ai_corrections;

SET search_path = public, extensions;

-- Koreksi koordinator: ubah prioritas manual, konfirmasi atau tolak kemungkinan duplikat, pisahkan laporan.
-- Bukan data publik; hanya koordinator yang membaca, hanya server (service_role) yang menulis.
CREATE TABLE IF NOT EXISTS public.ai_corrections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('priority_override', 'duplicate_merged', 'duplicate_dismissed', 'laporan_split')),
  kasus_id text NOT NULL REFERENCES public.kasus(id) ON DELETE CASCADE,
  laporan_id text REFERENCES public.laporan(id) ON DELETE SET NULL,
  target_kasus_id text REFERENCES public.kasus(id) ON DELETE SET NULL,
  actor_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 3 AND 500),
  before_value text,
  after_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_corrections_kasus_created ON public.ai_corrections (kasus_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ai_corrections_target ON public.ai_corrections (target_kasus_id);

ALTER TABLE public.ai_corrections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_corrections_select_koordinator_only ON public.ai_corrections;
CREATE POLICY ai_corrections_select_koordinator_only
  ON public.ai_corrections
  FOR SELECT
  TO authenticated
  USING (public.is_koordinator());

-- Batas biaya harian: jumlah dihitung di database agar server tetap stateless dan tidak memuat semua baris
CREATE INDEX IF NOT EXISTS idx_ai_runs_created ON public.ai_runs (created_at);

CREATE OR REPLACE FUNCTION public.sum_ai_cost_since(p_since timestamptz)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(estimated_cost_usd), 0)
  FROM public.ai_runs
  WHERE created_at >= p_since;
$$;

REVOKE ALL ON FUNCTION public.sum_ai_cost_since(timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sum_ai_cost_since(timestamptz) TO service_role;
