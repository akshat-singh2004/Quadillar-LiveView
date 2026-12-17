-- Migration: 20261217_v570_agent_swarm_telemetry.sql
-- Rules: S-01, S-02, IDN-10, IDN-11 (B0 Hardened append-only swarm telemetry)
-- Rollback note: DROP TABLE IF EXISTS public.agent_telemetry_feedback;
--                DROP TABLE IF EXISTS public.agent_telemetry_runs;
--                DROP FUNCTION IF EXISTS public.prevent_agent_telemetry_mutation();
--                (Additive only: zero existing tables or rows modified.)

BEGIN;

CREATE TABLE IF NOT EXISTS public.agent_telemetry_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  app_mode text NOT NULL CHECK (app_mode IN ('production', 'sandbox')),
  project_id text NOT NULL,
  pathname text NOT NULL DEFAULT '/',
  agent_id text NOT NULL,
  secondary_agent_id text,
  model_used text NOT NULL,
  hedged_triggered boolean NOT NULL DEFAULT false,
  deterministic_only boolean NOT NULL DEFAULT false,
  ttft_ms integer NOT NULL CHECK (ttft_ms >= 0),
  total_ms integer NOT NULL CHECK (total_ms >= 0),
  grounded_citations integer NOT NULL DEFAULT 0 CHECK (grounded_citations >= 0),
  turns_in_thread integer NOT NULL DEFAULT 1 CHECK (turns_in_thread >= 1),
  prompt_chars integer NOT NULL DEFAULT 0 CHECK (prompt_chars >= 0),
  response_chars integer NOT NULL DEFAULT 0 CHECK (response_chars >= 0),
  outcome text NOT NULL CHECK (outcome IN ('ok', 'boundary_declined', 'error')),
  spatial_focus_ids text[] NOT NULL DEFAULT '{}'::text[]
);

CREATE INDEX IF NOT EXISTS idx_agent_telemetry_runs_project_created
  ON public.agent_telemetry_runs (project_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_agent_telemetry_runs_agent_created
  ON public.agent_telemetry_runs (agent_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.agent_telemetry_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id text NOT NULL REFERENCES public.agent_telemetry_runs(run_id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  project_id text NOT NULL,
  verdict text NOT NULL CHECK (verdict IN ('accepted', 'edited', 'rejected')),
  actor_role text NOT NULL DEFAULT 'unknown',
  note text
);

CREATE INDEX IF NOT EXISTS idx_agent_telemetry_feedback_run_id
  ON public.agent_telemetry_feedback (run_id);

CREATE OR REPLACE FUNCTION public.prevent_agent_telemetry_mutation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  RAISE EXCEPTION 'agent_telemetry tables are append-only (B0_HARDENED)';
END;
$$;

DROP TRIGGER IF EXISTS trg_agent_telemetry_runs_immutable ON public.agent_telemetry_runs;
CREATE TRIGGER trg_agent_telemetry_runs_immutable
  BEFORE UPDATE OR DELETE ON public.agent_telemetry_runs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_agent_telemetry_mutation();

DROP TRIGGER IF EXISTS trg_agent_telemetry_feedback_immutable ON public.agent_telemetry_feedback;
CREATE TRIGGER trg_agent_telemetry_feedback_immutable
  BEFORE UPDATE OR DELETE ON public.agent_telemetry_feedback
  FOR EACH ROW EXECUTE FUNCTION public.prevent_agent_telemetry_mutation();

ALTER TABLE public.agent_telemetry_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_telemetry_runs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.agent_telemetry_feedback ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_telemetry_feedback FORCE ROW LEVEL SECURITY;

REVOKE ALL ON public.agent_telemetry_runs FROM anon;
REVOKE ALL ON public.agent_telemetry_feedback FROM anon;

DROP POLICY IF EXISTS agent_telemetry_runs_service_all ON public.agent_telemetry_runs;
CREATE POLICY agent_telemetry_runs_service_all
  ON public.agent_telemetry_runs
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS agent_telemetry_runs_auth_read ON public.agent_telemetry_runs;
CREATE POLICY agent_telemetry_runs_auth_read
  ON public.agent_telemetry_runs
  FOR SELECT
  TO authenticated
  USING (
    coalesce(auth.jwt() ->> 'role', '') IN ('admin', 'director', 'owner', 'pm', 'qa_lead')
    OR coalesce((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'director', 'owner', 'pm', 'qa_lead')
  );

DROP POLICY IF EXISTS agent_telemetry_feedback_service_all ON public.agent_telemetry_feedback;
CREATE POLICY agent_telemetry_feedback_service_all
  ON public.agent_telemetry_feedback
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS agent_telemetry_feedback_auth_read ON public.agent_telemetry_feedback;
CREATE POLICY agent_telemetry_feedback_auth_read
  ON public.agent_telemetry_feedback
  FOR SELECT
  TO authenticated
  USING (
    coalesce(auth.jwt() ->> 'role', '') IN ('admin', 'director', 'owner', 'pm', 'qa_lead')
    OR coalesce((auth.jwt() -> 'app_metadata' ->> 'role'), '') IN ('admin', 'director', 'owner', 'pm', 'qa_lead')
  );

COMMIT;
