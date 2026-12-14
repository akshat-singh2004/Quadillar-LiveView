-- Quadillar LiveView v4.7.0 — Live RLS Lockdown & Append-Only Ledger Immutability
-- Run inside Supabase Dashboard -> SQL Editor (take a DB snapshot first).

BEGIN;

-- 1) Ensure anonymous public role has ZERO table/sequence privileges now and on future tables
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;

-- 2) Drop every permissive "for dev", "_public_anon", or USING (true) policy across public schema
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (
        policyname ILIKE '%dev%'
        OR policyname ILIKE '%public_anon%'
        OR policyname ILIKE '%anon%'
        OR (
          COALESCE(qual, '') IN ('true', '(true)')
          AND tablename NOT IN ('profiles', 'visitor_access_requests')
        )
      )
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I;', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- 3) Enable RLS on all core commercial, governance, workforce & evidence tables if present
DO $$
DECLARE
  tbl TEXT;
  core_tables TEXT[] := ARRAY[
    'projects', 'project_members', 'ncr_escrow_gates', 'running_account_bills',
    'final_bill_settlements', 'payment_applications', 'bank_guarantees',
    'immutable_audit_logs', 'section_65b_certificates', 'evidentiary_artifact_hashes',
    'bocw_workmen_registry', 'biometric_turnstile_events', 'field_evidence_packets',
    'labor_roster_entries', 'safety_ptw_register', 'contract_claims_disputes',
    'notification_preferences', 'v2_users', 'v2_projects', 'v2_project_members',
    'v2_stage_gates', 'v2_gate_events', 'v2_drawing_revisions', 'v2_media_assets',
    'v2_invite_tokens', 'v2_document_claims', 'governor_events'
  ];
BEGIN
  FOREACH tbl IN ARRAY core_tables LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    END IF;
  END LOOP;
END $$;

-- 4) Lock project_members to membership-scoped read (no authenticated user can hijack other projects)
DO $$
BEGIN
  IF to_regclass('public.project_members') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "project_members_member_read" ON public.project_members;';
    EXECUTE '
      CREATE POLICY "project_members_member_read" ON public.project_members
      FOR SELECT TO authenticated
      USING (user_id = auth.uid());
    ';
  END IF;
END $$;

-- 5) Enforce DB-level append-only immutability on real production commercial ledger rows
--    (Blocks UPDATE/DELETE on non-ephemeral v2_commercial_ledger entries & immutable_audit_logs)
CREATE OR REPLACE FUNCTION public.prevent_commercial_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_TABLE_NAME = 'v2_document_claims' THEN
    IF OLD.namespace = 'v2_commercial_ledger' AND OLD.claim_key NOT LIKE 'ephemeral-%' THEN
      RAISE EXCEPTION 'IMMUTABLE_LEDGER_VIOLATION: Persisted commercial ledger row % cannot be modified or deleted.', OLD.claim_key;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  RAISE EXCEPTION 'IMMUTABLE_AUDIT_VIOLATION: Rows in % are append-only.', TG_TABLE_NAME;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.v2_document_claims') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_v2_commercial_ledger_immutable ON public.v2_document_claims;
    CREATE TRIGGER trg_v2_commercial_ledger_immutable
      BEFORE UPDATE OR DELETE ON public.v2_document_claims
      FOR EACH ROW EXECUTE FUNCTION public.prevent_commercial_ledger_mutation();
  END IF;

  IF to_regclass('public.immutable_audit_logs') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_immutable_audit_logs_worm ON public.immutable_audit_logs;
    CREATE TRIGGER trg_immutable_audit_logs_worm
      BEFORE UPDATE OR DELETE ON public.immutable_audit_logs
      FOR EACH ROW EXECUTE FUNCTION public.prevent_commercial_ledger_mutation();
  END IF;
END $$;

COMMIT;
