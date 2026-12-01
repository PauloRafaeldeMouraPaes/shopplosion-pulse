# Integration credentials (2026-12-01)

Migration `014_integration_credentials.sql` (production version `20261201005150`).

## Why

The owner asked on 2026-11-30 for online shopper data that runs without his computer. Mercado Livre publishes the weekly search trends of each category through its official API (`https://api.mercadolibre.com/trends/MLB/<category>`), which needs an OAuth access token. The token lasts about 6 hours and every refresh returns a new single-use refresh token, so the current pair must be stored where the worker can rewrite it.

## Change

`public.integration_credentials (provider, access_token, refresh_token, expires_at, oauth_state, oauth_state_expires_at, updated_at)`, row level security on, no policy, `REVOKE ALL FROM PUBLIC, anon, authenticated`. Only the service role (the source worker) reads and writes it. No other object changes.

The source worker:
- `GET .../pulse-external-source-worker/ml/start` stores a single-use state (15 minutes) and redirects to the Mercado Livre consent page;
- `GET .../ml/callback` checks the state, exchanges the code with `ML_CLIENT_ID` and `ML_CLIENT_SECRET` (Supabase secrets) and stores the tokens;
- refreshes the access token 30 minutes before it expires and stores the new refresh token.

## Acceptance

Staging (`Pulse Staging`, restored from pause on 2026-12-01), 9 of 9:
- RLS enabled; no policy;
- `anon` and `authenticated` have no select, insert, update or delete; a select as either role fails with insufficient privilege;
- the owner role writes the state, then the tokens (the worker's sequence), and reads them back;
- the provider check rejects a name outside `[a-z0-9_.-]`;
- the rollback statement drops the table.
Plus: `service_role` reads and writes. Security Advisor: one new INFO, `rls_enabled_no_policy` on this table, intended (service role only).

Production after the apply: RLS on, 0 policies, `anon` and `authenticated` without select, `service_role` with select, insert and update; ledger statement byte-identical to the repository file (md5 `7e573afb362f159f05dc9560eb2a2210`). The table is empty until the owner connects Mercado Livre.

## Rollback

```sql
DROP TABLE IF EXISTS public.integration_credentials;
```

With the table gone, the trends sources record `mercadolivre_not_connected` and every other source keeps working.
