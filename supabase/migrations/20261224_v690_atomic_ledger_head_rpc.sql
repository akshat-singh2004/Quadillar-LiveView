-- v6.9.0: Atomic O(1) Project Ledger Head Pointer & Concurrency-Safe Append RPC
-- Eliminates full-ledger scans and HTTP 409 SEQUENCE_CONFLICT under concurrent field syncs.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.project_ledger_heads (
  project_id_key TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  last_seq INTEGER NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
  head_sha256 TEXT NOT NULL DEFAULT repeat('0', 64),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.project_ledger_heads ENABLE ROW LEVEL SECURITY;

-- Fail-closed: no direct anon/authenticated reads or writes; server accesses via service_role / SECURITY DEFINER RPC.
REVOKE ALL ON TABLE public.project_ledger_heads FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.append_project_ledger_atomic(
  p_project_id TEXT,
  p_actor_id TEXT,
  p_actor_role TEXT,
  p_entry_type TEXT,
  p_payload JSONB,
  p_payload_sha256 TEXT,
  p_interlock_summary JSONB DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_proj_lower TEXT := lower(trim(p_project_id));
  v_last_seq INTEGER;
  v_prev_hash TEXT;
  v_next_seq INTEGER;
  v_chain_input TEXT;
  v_chain_hash TEXT;
  v_entry_id TEXT;
  v_claim_key TEXT;
  v_recorded_at TEXT := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  v_entry JSONB;
BEGIN
  IF v_proj_lower IS NULL OR length(v_proj_lower) = 0 THEN
    RAISE EXCEPTION 'project_id is required';
  END IF;

  -- Serialize concurrent writers for this specific project only (other projects run in parallel).
  PERFORM pg_advisory_xact_lock(hashtext('qdl_ledger:' || v_proj_lower));

  SELECT last_seq, head_sha256
    INTO v_last_seq, v_prev_hash
    FROM public.project_ledger_heads
   WHERE project_id_key = v_proj_lower
     FOR UPDATE;

  IF NOT FOUND THEN
    -- One-time O(log N) bootstrap from existing v2_document_claims tail row
    SELECT
      COALESCE((metadata->>'seq')::integer, 0),
      COALESCE(metadata->>'chainSha256', repeat('0', 64))
      INTO v_last_seq, v_prev_hash
      FROM public.v2_document_claims
     WHERE namespace = 'v2_commercial_ledger'
       AND claim_key LIKE (v_proj_lower || ':ledger:%')
     ORDER BY claim_key DESC
     LIMIT 1;

    v_last_seq := COALESCE(v_last_seq, 0);
    v_prev_hash := COALESCE(v_prev_hash, repeat('0', 64));

    INSERT INTO public.project_ledger_heads (project_id_key, project_id, last_seq, head_sha256, updated_at)
    VALUES (v_proj_lower, p_project_id, v_last_seq, v_prev_hash, now())
    ON CONFLICT (project_id_key) DO NOTHING;
  END IF;

  v_next_seq := v_last_seq + 1;

  -- Exact compact alphabetical JSON matching JS canonicalizeJson + JSON.stringify
  v_chain_input :=
    '{"entryType":' || to_json(p_entry_type)::text ||
    ',"payloadSha256":' || to_json(p_payload_sha256)::text ||
    ',"prevChainSha256":' || to_json(v_prev_hash)::text ||
    ',"projectId":' || to_json(p_project_id)::text ||
    ',"seq":' || v_next_seq::text || '}';

  v_chain_hash := encode(digest(convert_to(v_chain_input, 'UTF8'), 'sha256'), 'hex');
  v_entry_id := 'LDG-' || lpad(v_next_seq::text, 4, '0') || '-' || upper(left(v_chain_hash, 8));
  v_claim_key := v_proj_lower || ':ledger:' || lpad(v_next_seq::text, 6, '0');

  v_entry := jsonb_build_object(
    'entryId', v_entry_id,
    'projectId', p_project_id,
    'seq', v_next_seq,
    'entryType', p_entry_type,
    'recordedAt', v_recorded_at,
    'recordedByActorId', p_actor_id,
    'recordedByRole', p_actor_role,
    'prevChainSha256', v_prev_hash,
    'payloadSha256', p_payload_sha256,
    'chainSha256', v_chain_hash,
    'payload', p_payload
  );

  IF p_interlock_summary IS NOT NULL THEN
    v_entry := v_entry || jsonb_build_object('interlockSummary', p_interlock_summary);
  END IF;

  INSERT INTO public.v2_document_claims (namespace, claim_key, owner_signature, metadata)
  VALUES (
    'v2_commercial_ledger',
    v_claim_key,
    p_actor_id || ':' || p_actor_role || ':' || left(v_chain_hash, 16),
    v_entry
  );

  UPDATE public.project_ledger_heads
     SET last_seq = v_next_seq,
         head_sha256 = v_chain_hash,
         updated_at = now()
   WHERE project_id_key = v_proj_lower;

  RETURN v_entry;
END;
$$;

REVOKE ALL ON FUNCTION public.append_project_ledger_atomic(TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.append_project_ledger_atomic(TEXT, TEXT, TEXT, TEXT, JSONB, TEXT, JSONB) TO service_role;
