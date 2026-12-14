BEGIN;

ALTER TABLE public.v2_project_members
  ADD COLUMN IF NOT EXISTS authority_tier TEXT NOT NULL DEFAULT 'MEMBER'
    CHECK (authority_tier IN ('PRIMARY_OWNER', 'ENDORSED_ADMIN', 'MEMBER')),
  ADD COLUMN IF NOT EXISTS custom_grants TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  ADD COLUMN IF NOT EXISTS custom_revokes TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  ADD COLUMN IF NOT EXISTS endorsed_by_actor_id TEXT,
  ADD COLUMN IF NOT EXISTS endorsed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delegation_reason TEXT;

WITH first_members AS (
  SELECT DISTINCT ON (project_id) project_id, actor_id
  FROM public.v2_project_members
  WHERE active = true
  ORDER BY project_id,
    CASE WHEN role = 'HOMEOWNER' THEN 0 ELSE 1 END,
    ctid ASC
)
UPDATE public.v2_project_members m
SET authority_tier = 'PRIMARY_OWNER'
FROM first_members fm
WHERE m.project_id = fm.project_id
  AND m.actor_id = fm.actor_id
  AND NOT EXISTS (
    SELECT 1 FROM public.v2_project_members p
    WHERE p.project_id = m.project_id
      AND p.authority_tier = 'PRIMARY_OWNER'
      AND p.active = true
  );

COMMIT;
