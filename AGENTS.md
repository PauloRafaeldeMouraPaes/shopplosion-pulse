# Pulse: engineering instructions

These instructions are project-specific guardrails for coding agents. Apply them alongside the installed Superpowers skills when available. If a skill is unavailable in the current harness, follow the equivalent procedure below; do not pretend the plugin or subagents ran.

## Project priorities

Target user (owner's decision, 2026-11-19): the shopper insights team of a consumer goods manufacturer. Judge relevance and usability by their questions: who buys, how much and how often, for which occasion or mission, where, how they choose, and how they react to price. Market indicators (price, retail volume, search, production) are context, not shopper behaviour. `pulse-shopper-map.js` classifies every public evidence item by these questions; classify a new item there when adding it (`scripts/test-shopper-map.js` fails otherwise).

Built for any product category (owner's decision, 2026-11-20): chocolate is the first category, not the scope. No page, script or test may fix a category in its logic. To add a category: (1) add an entry to `CATEGORIES` in `pulse-shopper-map.js` (key = the `categoria` value of its evidence, label, search terms, optional pilot files); (2) add its evidence through `scripts/sync-public-evidence.js --add` and classify each item in `MAP`; (3) if it has a price pilot, its brand rules and benchmark segment go in its `pilot.json` (`price_index`), and `scripts/pilot-autonomy.js` writes its price file; (4) for private signals, set `industries.signal_topic_terms` of the industry with the service role (`docs/database/signal-topic-per-industry-2026-11-23.md`): the signal workers read the topic from there and name no category; (5) for a weekly pilot, create its `pilot.json` (same fields as `docs/pilot-chocolate/pilot.json`: capture kit, NFC-e search terms and description filter, Trends views and seasonal calendar, retail stopwords, price brand rules and benchmark) and add it to `pilots.json`; `scripts/pilot-autonomy.js`, `scripts/capture-economiza-alagoas.py`, `scripts/trends-term-screen.js`, `scripts/parse-google-trends-export.js` and the kit integrity test run for every registered pilot. `scripts/test-no-fixed-category.js` fails when a logic file names a category. A buyer-specific build (for one client's category) is a separate project, not a change to the shared logic.

Product first, visible in every step (owner, 2026-12-29): the goal is the final product a buyer would pay for, judged on the front-end, not code improvements. Every improvement must (1) change something the user sees or the content shown, or say plainly that it does not and why it still matters; (2) pass a browser test of the affected pages; (3) be reported to the owner with before and after screenshots (desktop 1440x900 and mobile 390x844) and the content that changed. Evaluate the product with the agents in `.claude/agents/` (buyer, business, front-end QA) after significant front-end changes and before demonstrations, and prioritise work by their findings and the business plan.

Two layers in every shopper reading (owner, 2026-11-23): the shopper as a whole (evidence that is not about any registered category) and what is specific to the category read. Evidence of another category is never shown as general.

1. Preserve existing Pulse architecture, product scope, routes, IDs, anchors, and workflows unless the task explicitly asks to change them. Visual polish is not a redesign.
2. For design work, use `design/tokens.json` as the source of truth, followed by `pulse-tokens.css` and `docs/DESIGN_SYSTEM_SYNC.md`. Do not silently replace existing patterns with a new design system.
3. Prefer the smallest change that solves the evidenced problem. Avoid new screens, abstractions, dependencies, data pipelines, and schema objects unless they are necessary for the accepted scope.
4. Work autonomously when the request is sufficiently clear. Use conservative, reversible assumptions and document them instead of repeatedly asking questions. Ask only when a material decision cannot safely be inferred.
5. Do not claim work is done, fixed, or passing without fresh, relevant verification evidence.

## Development workflow

Use the corresponding Superpowers skills when available:

- **New or ambiguous product behavior (`brainstorming`):** identify the user outcome, non-goals, constraints, and acceptance criteria before implementation. If the request already specifies these sufficiently, do not add a redundant discovery round.
- **Multi-step work (`writing-plans`):** define the smallest testable tasks and affected files. Create a plan artifact only when it helps coordination or traceability, not for routine edits.
- **Feature or bug fix (`test-driven-development`):** add a focused test, run it to confirm the expected failure, implement the smallest fix, then rerun the test and relevant regression suite. Do not invent a test result when the environment cannot run it.
- **Unexpected behavior or failing checks (`systematic-debugging`):** reproduce, inspect the failure and recent changes, trace the failing data/control path, establish root cause, and only then patch. Avoid chains of speculative fixes.
- **Before reporting completion (`verification-before-completion`):** run the actual relevant command or inspect the actual completed CI run for the exact commit; distinguish verified, unverified, and blocked items.
- **Review (`requesting-code-review` / `receiving-code-review`):** examine feedback against the repository, requirements, security and tests. Fix valid blocking issues; explain evidence-based disagreement rather than accepting or rejecting feedback reflexively.
- **Branch completion (`finishing-a-development-branch`):** confirm the target branch and test status, then follow the release hygiene rule below; changes affecting production data, schema, grants or security are never merged or deployed without staging validation.

Do not claim that subagents, worktrees, local commands, browser tests or local files were used unless they actually were available and used. Parallelize only independent work when the current environment supports it.

## Pulse-specific safety gates

- **Database migrations:** consult `docs/database/migration-lineage-reconciliation.md` before any schema release. The production history is not fully reconciled; do not use `supabase db push`, apply production DDL, alter grants, or merge a database-changing PR until the complete migration lineage is evidence-backed and the change has passed isolated/staging validation with a documented rollback.
- **Production data and security:** prefer read-only diagnosis first. Do not bulk-revoke grants or modify SECURITY DEFINER functions without call-graph analysis and tests for both denied client access and legitimate trusted scheduler/worker paths.
- **Multi-tenancy:** test tenant boundaries at the database/API layer. Do not rely solely on UI hiding or caller-provided industry IDs.
- **Evidence and shopper intelligence:** keep source, timestamp, scope, capture status, and limitations explicit. Never fabricate a capture, timestamp, export, hash, price, shopper signal or trend. Industry/product announcements are not proof of shopper behavior. Preserve rejected/dismissed states unless the task explicitly authorizes a reviewed state transition.
- **Category pilots:** the gates are rules since 2026-11-04 (`autonomy-rules-v1.md` in the capture kit of each pilot, applied by `scripts/pilot-autonomy.js` to every pilot in `pilots.json`, checked in CI). Do not mark the baseline started or validated until the computed gates in `AUTONOMY_STATUS.md` say so; only the exception queue goes to a person.
- **External source access:** respect HTTP 403, terms, rate limits and licensing; do not bypass access controls.
- **Public evidence base:** `index.html` holds the canonical JSON; regenerate `pulse-public-evidence.js` and `supabase/functions/pulse-ask-ai/public-evidence.ts` with `node scripts/sync-public-evidence.js`, never by hand. Every item needs the seven provenance fields and `fato_verificado_na_fonte` starting with `SIM` (CI fails otherwise; the page and the Ask AI hide unqualified items). The public base never names a brand. New IBGE PMC and IPCA months come from `scripts/update-ibge-pmc-evidence.py` and `scripts/update-ibge-ipca-evidence.py`, not from manual edits.
- **Owner's writing rules:** user-facing text is Portuguese, direct, without emojis and without em or en dashes (use colons).
- **Release hygiene:** use a focused branch and PR; run relevant tests and audits; inspect the final diff. The owner authorized autonomous merges: a PR may be merged when every check of its exact commit passed, and the work is done only after the Pulse Production Release of the merge commit succeeded and `python3 scripts/verify_published_artifact.py --require-release --cache-key <sha>` reports the published files identical. PRs that change the database, grants, RLS or security stay drafts until staging validation. Edge Functions are deployed only through the guarded workflows (`pulse-supabase-ask-ai-deploy.yml`; `pulse-supabase-signal-workers-deploy.yml` for the four signal workers: source, signal, backstop and intelligence), and each deploy is recorded in `supabase/functions/DEPLOYMENT_MANIFEST.json`.

## Installed agent tooling (project scope, `.claude/settings.json`)

- Plugins: `superpowers@anthropic-plugin-directory`, `impeccable@impeccable` (design skill; its hooks run a checksum-verified engine on edits and at turn end), `task-observer@one-skill-to-rule-them-all` (activation block in `CLAUDE.md`, session-start hook in `.claude/hooks/`, workspace `.task-observer/`). A reviewed copy of the skill is pinned in `.claude/skills/task-observer` (rebelytics/one-skill-to-rule-them-all, commit bd8c7987728da405f5129de8c07b943f68155fc8, version 3.15.4, CC-BY-4.0) so sessions that do not load the project plugins still resolve it; the hook falls back to it. To update it, copy `skills/task-observer` from a reviewed newer commit and change the commit here.
- Skill: `.claude/skills/find-skills` (Vercel skills CLI, pinned in `skills-lock.json`). Install new skills at project scope and review them before committing; they run with full agent permissions.
- Not installed: claude-mem (requires account sign-in, a paid trial or plan usage, and sends tool activity to an observer model; conflicts with the no-cost and no-secrets rules). Persistent memory for this project stays in the claude.ai project docs and this file.

## Current state

Open items, owner decisions and the last incidents are in `docs/PULSE_PENDENCIAS.md`; read it at the start of a session and keep it current when an item closes.

## Reporting

Report the actual commit/branch and verification evidence, then list only material gaps or blockers. Keep status updates useful and avoid repeating a question or emitting a progress loop. A green check on one commit does not verify a later commit.
