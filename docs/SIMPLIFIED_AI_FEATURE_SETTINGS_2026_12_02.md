# Simplified AI feature settings - 2 December 2026

Base: PMWaypoint_Simplified_AI_Management_Updated.zip. Keep the five-entry AI Management sidebar and all existing feature URLs.

## Basic setup

- Resume analysis and writing suggestions share model and key selectors. A mixed existing assignment is shown as such and remains unchanged until the administrator explicitly chooses a shared value. Both capabilities may be enabled independently, or together. Document extraction retains its dedicated `resume_extract_api_key` pool and independent approved model; it must not silently reuse the interactive credential. An invalid placeholder model, such as `your_model`, is shown as unavailable. The existing local extraction and explicit user consent are unchanged.
- Interview answer review uses the same reusable basic form. The actual saved-operation test remains available, as does the existing extraction-key test. Saving settings never sends an AI request.
- Advanced settings retain the existing per-operation route editor and versioned instructions, including budget controls, request limits, output tokens, credits and failover. These are not changed by the basic form.
- PMP: common model selection with existing individual overrides, existing connection management, and collapsed exam-reference details. Scores and exam configuration are unaffected.
- Course: enable and membership controls remain visible; optional usage limits, context controls and instructions are collapsed. The fixed GPT-5 Nano safety policy is retained.
- Trends: existing connection, scheduling and audience controls remain visible; source quality and report template settings are collapsed.
- Daily Challenge: existing connection and answer review controls remain visible; optional fallback and retry settings are collapsed. No generation or scheduling behavior has changed.

## Save behavior

`PUT /admin/ai/workspace/assistant-settings/{section}` accepts only the explicitly changed basic fields and their previous values for the resume or interview module. Existing verified-admin permission, approved models/prices, credential-pool validation, published-prompt checks, and audit records are retained. The batch uses a transaction and locks existing records; incompatible selections or stale saved values reject the whole batch. An invalid existing model can be disabled without replacing the connection. Existing backup settings and quotas are retained. There are no new tables, migrations, dependencies, or AI runtime changes.

## Verification and deployment

Run `npm ci`, `npm run types:check`, `npm run build`, `php artisan optimize:clear`, and `php artisan test --filter=AssistantBasicSettingsTest` in the local test environment before publishing. Node.js 22.18 or newer compatible with the installed tooling is recommended. Preserve `.env`, persistent storage, credentials, and database. This archive does not contain compiled frontend assets. No migration is introduced by this update.

Targeted Node regression suite: 63 of 65 pass with `--experimental-strip-types` on Node 22.16. The two unchanged failures also occur in the base project (old Daily Challenge static assertions). New Laravel feature tests are supplied for preservation, rollback, stale edits, authorization, and disabling an invalid extraction model, but they cannot be executed in the provided environment without Composer dependencies. Full TypeScript checks, production build and visual browser verification also remain outstanding because project dependencies are absent. PHP and TSX syntax checks pass.
