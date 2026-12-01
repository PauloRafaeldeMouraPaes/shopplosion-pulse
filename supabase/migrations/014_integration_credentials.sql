-- 014: OAuth credentials of external data APIs (first use: Mercado Livre search trends, 2026-11-30).
-- Service role only: row level security on, no policy, no grant to anon or authenticated.
-- Rollback: DROP TABLE IF EXISTS public.integration_credentials; (the source worker then records
-- "mercadolivre_not_connected" for the trends sources and keeps every other source working).

CREATE TABLE IF NOT EXISTS public.integration_credentials (
  provider text PRIMARY KEY CHECK (provider ~ '^[a-z0-9_.-]+$'),
  access_token text,
  refresh_token text,
  expires_at timestamptz,
  oauth_state text,
  oauth_state_expires_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.integration_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.integration_credentials FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.integration_credentials IS
  'OAuth credentials of external data APIs used by the Pulse workers. Service role only: RLS enabled without policies, no grants to anon or authenticated.';
