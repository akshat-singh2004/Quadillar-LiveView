-- Appendix D.1 Database Audit (every query must return 0 rows in production)
SELECT tablename, policyname, cmd, roles FROM pg_policies
WHERE schemaname = 'public'
  AND tablename NOT IN ('profiles', 'visitor_access_requests')
  AND (qual = 'true' OR with_check = 'true' OR 'anon' = ANY(roles) OR 'public' = ANY(roles));

SELECT c.relname AS table_name,
       CASE WHEN NOT c.relrowsecurity THEN 'RLS_OFF' ELSE 'RLS_NOT_FORCED' END AS problem
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
  AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity);

SELECT table_name, privilege_type FROM information_schema.role_table_grants
WHERE grantee = 'anon' AND table_schema = 'public';

SELECT n.nspname, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname IN ('public', 'private') AND p.prosecdef
  AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(p.proconfig, '{}'::text[])) c WHERE c LIKE 'search_path=%');

SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'v'
  AND NOT ('security_invoker=true' = ANY (coalesce(c.reloptions, '{}'::text[])));
