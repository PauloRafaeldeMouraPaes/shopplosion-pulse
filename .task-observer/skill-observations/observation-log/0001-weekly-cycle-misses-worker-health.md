---
id: 1
title: "Weekly autonomous cycle does not check that production scheduled workers are succeeding"
status: actioned
type: internal
skill: []
proposes_skill: []
target_file: ["scheduled task trig_016tHfiXmZULXhyxRzi9gPbV (Pulse weekly cycle prompt)"]
siblings_checked: "none: target is a scheduled-task prompt, not a skill; no family registry exists"
area: "weekly cycle health checks"
date: 2026-12-21
session_context: "defect sweep requested by the owner; found every Supabase worker returning HTTP 403 since 2026-12-18"
parked_until:
resolved: 2026-12-29
resolution: "Daily read-only scheduled task trig_0141BNmRBf8pEAsGZahCWdn6 (Pulse: saúde dos workers) with the Supabase connector checks net._http_response, fetch runs and cron run details and messages the owner only on failure; the weekly cycle has no Supabase connector, so the check lives in its own task"
reference:
commands_verified: "run: net._http_response latest rows show 403 internal_auth_failed; run: edge_logs show 1441 x 401 on /rest/v1/rpc/verify_pulse_internal_token in 24h; run: max(intelligence_source_fetch_runs.started_at) = 2026-12-18 18:00 UTC"
next_actor: review
use_evidence:
escalated:
---

**Issue:** From 2026-12-18 between 18:00 and 21:00 UTC every scheduled Edge Function worker (index, source, signal, backstop, intelligence, ask-ai, rag-eval) was rejected: the API answers 401 to the platform-injected secret key, so each worker returns 403. The weekly cycle of 2026-12-21 ran and reported success without noticing, because it checks captures, CI and releases, never the scheduled jobs' outcomes. The stop was found only by an owner-requested defect sweep three days later.

**Suggested improvement:** Add a step to the weekly cycle prompt: read-only check of the last successful run per scheduled job (latest net._http_response status per worker URL, max started_at of intelligence_source_fetch_runs, cron.job_run_details failures) and put any job without a success in the last 24 hours in the exception queue.

**Principle:** An autonomous routine that reports health must check the outcome of every scheduled production job it depends on, not only the jobs it runs itself; a green report over unchecked jobs hides silent outages.
