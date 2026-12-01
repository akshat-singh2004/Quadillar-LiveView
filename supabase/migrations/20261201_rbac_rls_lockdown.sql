BEGIN;

-- 1. Patch privilege escalation: strictly read app_metadata (never user-writable user_metadata)
CREATE OR REPLACE FUNCTION public.auth_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT UPPER(COALESCE(
    auth.jwt() -> 'app_metadata' ->> 'role',
    'ANON'
  ));
$$;

-- 2. Extend operator role assignment helper to support pilot roles
CREATE OR REPLACE FUNCTION public.assign_quadillar_operator_role(
  target_email TEXT,
  target_role TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  normalized_role TEXT := UPPER(TRIM(target_role));
  updated_id UUID;
BEGIN
  IF normalized_role NOT IN (
    'ADMIN', 'SEOR', 'QS_COMMERCIAL', 'AUDITOR',
    'DIRECTOR', 'PMC_LEAD', 'PRINCIPAL_ARCHITECT',
    'SITE_ENGINEER', 'CONTRACTOR', 'QA_QC_ENGINEER',
    'QS_BILLING', 'CLIENT_EXECUTIVE'
  ) THEN
    RAISE EXCEPTION 'Invalid Quadillar RBAC role: %', target_role;
  END IF;

  UPDATE auth.users
  SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{}'::jsonb)
    || jsonb_build_object('role', normalized_role)
  WHERE LOWER(email) = LOWER(TRIM(target_email))
  RETURNING id INTO updated_id;

  IF updated_id IS NULL THEN
    RAISE EXCEPTION 'No Supabase Auth user found for email: %', target_email;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'user_id', updated_id,
    'email', LOWER(TRIM(target_email)),
    'role', normalized_role
  );
END;
$$;

REVOKE ALL ON FUNCTION public.assign_quadillar_operator_role(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.assign_quadillar_operator_role(TEXT, TEXT) TO service_role;

-- 3. Expand project_membership_role_check to keep legacy roles + allow new pilot roles
ALTER TABLE public.project_membership
  DROP CONSTRAINT IF EXISTS project_membership_role_check;

ALTER TABLE public.project_membership
  ADD CONSTRAINT project_membership_role_check
  CHECK (role = ANY (ARRAY[
    'ADMIN'::text,
    'SEOR'::text,
    'AUDITOR'::text,
    'QS_COMMERCIAL'::text,
    'DIRECTOR'::text,
    'PMC_LEAD'::text,
    'PRINCIPAL_ARCHITECT'::text,
    'SITE_ENGINEER'::text,
    'CONTRACTOR'::text,
    'QA_QC_ENGINEER'::text,
    'QS_BILLING'::text,
    'CLIENT_EXECUTIVE'::text
  ]));

CREATE UNIQUE INDEX IF NOT EXISTS idx_project_membership_project_user
  ON public.project_membership (project_id, user_id);
CREATE INDEX IF NOT EXISTS idx_project_membership_user_project
  ON public.project_membership (user_id, project_id);

INSERT INTO public.project_membership (project_id, user_id, role)
SELECT
  'GOMTI-NAGAR-PH1-FITOUT',
  u.id,
  UPPER(COALESCE(u.raw_app_meta_data->>'role', 'AUDITOR'))
FROM auth.users u
ON CONFLICT (project_id, user_id) DO NOTHING;

-- 4. SECURITY DEFINER project access & write-permission helpers
CREATE OR REPLACE FUNCTION public.has_project_access(p_project_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.auth_user_role() IN ('DIRECTOR', 'ADMIN')
    OR EXISTS (
      SELECT 1
      FROM public.project_membership pm
      WHERE pm.project_id = p_project_id
        AND pm.user_id = (SELECT auth.uid())
    );
$$;

CREATE OR REPLACE FUNCTION public.can_write_project(p_project_id text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.auth_user_role() IN ('DIRECTOR', 'ADMIN')
    OR EXISTS (
      SELECT 1
      FROM public.project_membership pm
      WHERE pm.project_id = p_project_id
        AND pm.user_id = (SELECT auth.uid())
        AND UPPER(pm.role) IN (
          'ADMIN', 'SEOR', 'QS_COMMERCIAL',
          'DIRECTOR', 'PMC_LEAD', 'PRINCIPAL_ARCHITECT',
          'SITE_ENGINEER', 'CONTRACTOR', 'QA_QC_ENGINEER', 'QS_BILLING'
        )
    );
$$;

REVOKE ALL ON FUNCTION public.has_project_access(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_project_access(text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.can_write_project(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_write_project(text) TO authenticated, service_role;

-- 5. Lock down project_membership itself
ALTER TABLE public.project_membership ENABLE ROW LEVEL SECURITY;
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'project_membership'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.project_membership', pol.policyname);
  END LOOP;
END $$;

CREATE POLICY "Members view own project_membership"
  ON public.project_membership FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.auth_user_role() IN ('DIRECTOR', 'ADMIN'));

CREATE POLICY "Directors manage project_membership"
  ON public.project_membership FOR ALL TO authenticated
  USING (public.auth_user_role() IN ('DIRECTOR', 'ADMIN'))
  WITH CHECK (public.auth_user_role() IN ('DIRECTOR', 'ADMIN'));

-- 6. Replace wide-open public policies on all 8 operational tables with project-scoped RLS
DO $$
DECLARE
  tbl TEXT;
  pol RECORD;
  target_tables TEXT[] := ARRAY[
    'statutory_audit_dossiers',
    'site_hindrance_register',
    'eot_claim_dossiers',
    'project_compliance_artifacts',
    'contract_claims_disputes',
    'governed_milestone_ledger',
    'material_reconciliation_records',
    'rebar_cutting_schedules'
  ];
BEGIN
  FOREACH tbl IN ARRAY target_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (project_id)', 'idx_' || tbl || '_project_id', tbl);

    FOR pol IN
      SELECT policyname FROM pg_policies
      WHERE schemaname = 'public' AND tablename = tbl
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl);
    END LOOP;

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.has_project_access(project_id))',
      'rls_select_' || tbl, tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (public.can_write_project(project_id))',
      'rls_insert_' || tbl, tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (public.can_write_project(project_id)) WITH CHECK (public.can_write_project(project_id))',
      'rls_update_' || tbl, tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (public.auth_user_role() IN (''DIRECTOR'', ''ADMIN''))',
      'rls_delete_' || tbl, tbl
    );
  END LOOP;
END $$;

COMMIT;
