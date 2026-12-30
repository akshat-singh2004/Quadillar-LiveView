-- QuadMax Phase 4: Role-Scoped Stakeholder Jarvis Memory (Autopilot)
CREATE TABLE IF NOT EXISTS public.v2_quadmax_memory (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  persona_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('DIRECTIVE', 'THREAD_TURN', 'PINNED_HOLD')),
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_v2_quadmax_memory_scope
  ON public.v2_quadmax_memory (project_id, actor_id, kind, created_at DESC);

ALTER TABLE public.v2_quadmax_memory ENABLE ROW LEVEL SECURITY;

-- Fail-closed RLS: direct anon/authenticated PostgREST access denied by default;
-- all reads/writes flow through authenticated Next.js V2 API routes using service_role
-- after HMAC session verification and Core/Autopilot entitlement gating.
REVOKE ALL ON TABLE public.v2_quadmax_memory FROM anon;
REVOKE ALL ON TABLE public.v2_quadmax_memory FROM authenticated;
