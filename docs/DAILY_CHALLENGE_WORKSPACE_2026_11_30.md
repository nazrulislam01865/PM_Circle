# Daily Challenge admin workspace — 30 November 2026

## Scope and navigation

Dedicated Daily Challenge menu opens `/admin/ai/daily-challenge/workspace`. The legacy settings URL redirects to Setup; legacy mutation endpoints remain for compatibility. The module's own navigation mirrors the supplied screenshots: Analytics, Challenges, Comment moderation, Setup. Setup has Schedule, Topics & content, AI & fallback, Run history. Existing admin brand, Inter typography, design tokens, shared controls and AI connection workflow are reused. The original screenshot message ended with `prototype link:` but did not include a URL. No prototype was fetched. Analytics and moderation layouts are inferred from the screenshots' menu labels, not approved visual references.

## Functional changes

- Separate generation and publishing clocks (Asia/Dhaka), daily or Monday–Friday frequency, discussion duration and automatic/editor approval rule. Existing installations keep prior generation cadence until a new schedule is saved. Published content keeps its pinned expiry.
- Draft and published lists use bounded pagination. New draft creates an unpublished manual record; test generation uses the existing budgeted editorial AI queue and never creates a publish slot. Saved content can be reviewed, approved, and assigned to a free publishing date. Published content supports existing expiry editing, not retroactive rewriting of member responses.
- Topic rotation uses the existing persisted topic guidance until custom topics are saved. Custom rotation applies cooldown and weighted difficulty; duplicate review uses bounded lexical title and scenario-word similarity, not an embedding model. Template instructions map to the existing structured schema and ten-point rubric. Existing key facts, tags and assessment criteria remain mandatory to preserve public cards and deterministic rubric validation.
- AI model/credentials use the existing AI Workspace. Generation timeout (8–45 seconds), retry limit, fallback rule and answer review controls are saved in the same policy. Real connection test reuses the existing diagnostic. Simulate timeout is a dry-run explanation only; no real request is forced to fail.
- Confirmed terminal retryable failures may consume an approved unused backup if the configured fallback allows it. Original failed draft/request history is retained. Ambiguous provider outcomes never trigger a replay or fallback. Missed slots log an audit entry and can notify active verified admins via existing in-app notifications; the recipient group is the existing admin role (not a new editorial role). The history screen shows recent AI requests, publication events and audit decisions.
- Response moderation uses existing soft deletion; no hard deletion or rewriting of historical content. Manual daily challenges retain truthful `ai_generated=false`, while review/expiry are governed by their daily slot.

## Database

Run the additive migration `2026_11_30_000010_extend_daily_challenge_workspace.php`. It adds nullable generation time, frequency and JSON workspace rules to the existing settings row. No new database tables or destructive data migrations. Backup drafts reuse existing encrypted editorial drafts with unique slot keys, AI request and audit tables.

## Verification and deployment

PHP syntax checks passed on affected PHP files. Global TypeScript transpilation reported no syntax diagnostics for changed TSX files. The eleven Daily Challenge source-level regression checks passed after adapting two existing regression files to the new approved workflow. These are structural assertions, not runtime, database, browser, or live provider tests. The uploaded source lacks Composer vendor dependencies. npm offline install failed on an uncached package; online install did not complete within the execution limit, and installed Node 22.16.0 is below Vite Plus's required 22.18.0. Full Laravel tests, full TypeScript checking, asset compilation, browser screenshots and responsive verification remain required before production. Old compiled assets were deliberately excluded from this delivery so the new UI cannot be mistaken for an already compiled release.

On a staging machine with the project's supported PHP, PostgreSQL/Redis and Node >=22.18.0 in the Node 22 line, restore the existing environment configuration, install locked dependencies, apply the migration, regenerate Wayfinder routes if required, build assets, run all existing tests, and verify the scheduled jobs and worker restart. No production deployment was performed.
