-- Migration: 20261215_b0_bible_db_hardening.sql
-- Rules: S-01, S-02, IDN-10, IDN-11, Appendix D.1
-- Rollback note: ALTER TABLE public.<t> NO FORCE ROW LEVEL SECURITY;
--                ALTER VIEW public.<v> RESET (security_invoker);
--                ALTER FUNCTION public.<fn>(<args>) RESET search_path;
--                (Non-destructive: zero rows modified or deleted.)

BEGIN;

DO $$
DECLARE t RECORD;
BEGIN
  FOR t IN
    SELECT c.relname AS table_name
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
      AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity)
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t.table_name);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY;', t.table_name);
  END LOOP;
END $$;

DO $$
DECLARE v RECORD;
BEGIN
  FOR v IN
    SELECT c.relname AS view_name
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'v'
      AND NOT ('security_invoker=true' = ANY (coalesce(c.reloptions, '{}'::text[])))
  LOOP
    EXECUTE format('ALTER VIEW public.%I SET (security_invoker = true);', v.view_name);
  END LOOP;
END $$;

DO $$
DECLARE fn RECORD;
BEGIN
  FOR fn IN
    SELECT n.nspname AS schema_name, p.proname AS fn_name,
           pg_get_function_identity_arguments(p.oid) AS fn_args
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname IN ('public', 'private') AND p.prosecdef
      AND NOT EXISTS (
        SELECT 1 FROM unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        WHERE cfg LIKE 'search_path=%'
      )
  LOOP
    EXECUTE format('ALTER FUNCTION %I.%I(%s) SET search_path = public, extensions;', fn.schema_name, fn.fn_name, fn.fn_args);
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %I.%I(%s) FROM PUBLIC, anon, authenticated;', fn.schema_name, fn.fn_name, fn.fn_args);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %I.%I(%s) TO service_role;', fn.schema_name, fn.fn_name, fn.fn_args);
  END LOOP;
END $$;

COMMIT;
