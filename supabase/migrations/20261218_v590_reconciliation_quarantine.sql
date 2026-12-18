-- v5.9.0 Autonomous Cross-Tally Reconciliation Runs & Data Quarantine Firewall
-- Append-only audit log with FORCE ROW LEVEL SECURITY

CREATE TABLE IF NOT EXISTS public.reconciliation_grid_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id text NOT NULL,
  grid_version text NOT NULL DEFAULT '5.9.0',
  status text NOT NULL CHECK (status IN ('CLEAN', 'VARIANCES_DETECTED', 'QUARANTINE_REQUIRED')),
  rows_inspected integer NOT NULL DEFAULT 0,
  clean_rows_processed integer NOT NULL DEFAULT 0,
  quarantined_count integer NOT NULL DEFAULT 0,
  variance_count integer NOT NULL DEFAULT 0,
  tallies_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  variances_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  report_sha256 text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_recon_runs_project_created
  ON public.reconciliation_grid_runs (project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.data_quarantine_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id text NOT NULL,
  shard text NOT NULL,
  record_id text NOT NULL,
  reason text NOT NULL,
  severity text NOT NULL CHECK (severity IN ('warn', 'critical')),
  payload_sha256 text NOT NULL,
  report_sha256 text NOT NULL,
  review_status text NOT NULL DEFAULT 'PENDING_REVIEW'
    CHECK (review_status IN ('PENDING_REVIEW', 'APPROVED_OVERRIDE', 'REJECTED_DISCARDED')),
  reviewed_by text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quarantine_project_status
  ON public.data_quarantine_queue (project_id, review_status, created_at DESC);

-- Prevent mutation/deletion of sealed reconciliation runs (append-only)
CREATE OR REPLACE FUNCTION public.prevent_recon_run_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'reconciliation_grid_runs is append-only; UPDATE and DELETE are prohibited.';
END;
$$;

DROP TRIGGER IF EXISTS trg_reconciliation_grid_runs_immutable ON public.reconciliation_grid_runs;
CREATE TRIGGER trg_reconciliation_grid_runs_immutable
  BEFORE UPDATE OR DELETE ON public.reconciliation_grid_runs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_recon_run_mutation();

ALTER TABLE public.reconciliation_grid_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reconciliation_grid_runs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.data_quarantine_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_quarantine_queue FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS recon_runs_service_all ON public.reconciliation_grid_runs;
CREATE POLICY recon_runs_service_all
  ON public.reconciliation_grid_runs
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS quarantine_service_all ON public.data_quarantine_queue;
CREATE POLICY quarantine_service_all
  ON public.data_quarantine_queue
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
