# Contextual AI resume writing suggestions

## Root cause
The field-level `resume_rewrite` operation used a stored rewrite-only prompt and sent only the selected textarea. The model was not given the surrounding relevant facts and could return a paragraph paraphrase instead of useful new content ideas.

## Changes
- Append mandatory field-level career coaching guidance in the existing AI execution service, including for older published rewrite-only prompts. The existing response schema (`suggested_text` and `reason`) remains compatible with queued and historical requests. In new inline reviews, `reason` is used to present actionable content ideas separately.
- Provide optional editable related facts from the existing draft: bounded role/skills/experience/education/project evidence for a summary, or the selected entry's relevant non-target fields. Dedicated contact fields and project team member fields are not collected. The user sees and can remove or edit all optional facts before consent. No additional database lookup or model invocation is introduced.
- Validate optional facts only for draft writing, enforce a 1500-character optional-facts limit, count both inputs against the 5000-character draft cap and configured feature limit, and retain encrypted payload storage and versioned consent. The existing AI gateway, moderation, credit reservation, budget, idempotency and queue remain in use.
- Keep the inline original/suggested text comparison. Preserve list formatting through model instructions; request substantive evidence-based improvements and two to four section-specific ideas/questions. Do not insert unconfirmed achievements, metrics, skills or qualifications into the suggested wording. Keep ideas separate from Apply suggestion. Prevent applying unchanged text or a result based on edited context until regeneration; changing optional facts requires renewed consent. The model's actual compliance must still be reviewed by the member.
- Full-resume analysis, extraction, membership entitlements, tariffs, and feature configuration are unchanged. No migration or dependency changes.

## Verification
- Six new focused Node regression tests pass (three execute the real context helper and three check integration contracts).
- Selected existing resume and centralized AI regression tests: baseline 24/26, updated 30/32; identical two pre-existing failures: `sample and private draft are separated and submission is explicit` and `file validation and sample isolation stay intact`.
- Six PHP files pass syntax checks, three TypeScript/TSX files pass transpilation syntax checks, and the new context helper passes standalone strict TypeScript checking.
- Seven isolated PHP context assertions pass with minimal User/Extractor stubs and an iconv-backed mb_strlen fallback. This is not a Laravel integration run.
- Added three Laravel integration tests for consent/context limits, HTTP validation, and single-request mocked-provider coaching/credit settlement. They were not executed: Composer/vendor, mbstring and database driver dependencies are missing in this environment. Full frontend type-check/build, browser and live AI output tests are also not verified (node_modules absent; no provider credentials used).

## Deployment
Use the changed-files archive as an overlay on the corresponding source version. Run `npm ci`, `npm run types:check`, `npm run build`, `php artisan optimize:clear`, and `php artisan queue:restart` on the server as appropriate. If running Horizon, terminate it gracefully using `php artisan horizon:terminate` and let the process manager restart it instead. Test locally with `php artisan test --filter=ResumeAiWorkspaceIntegrationTest`. No database migration or seeding is needed. Do not overwrite live `.env` or storage. The full source archive excludes the old compiled frontend build, session data, development request traces and macOS archive metadata. Rebuild before serving.
