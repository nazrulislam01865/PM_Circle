# Course AI — Nano-only safety and reply limits

## Scope
Course tutoring, reading questions, and practice answer feedback use the existing `lesson_ai_assistant` operation. The OpenAI provider now performs three sequential Responses API operations using the selected Course AI credential and `gpt-5-nano`: input safety, lesson response, output safety. No course request uses `/moderations`. Other AI features retain their existing safety policy.

The safety checks use a strict boolean JSON schema and fail closed on rejection, refusal or invalid output. They are model-based classifications, not equivalent to a dedicated moderation classifier; evaluate representative English and Bangla inputs and outputs before production. Each classifier can use up to 512 output tokens. The existing provider usage and USD budget include all three calls. A learner is charged the configured credit tariff only once for a successful request. Known costs are recorded for failures; ambiguous paid stages retain reservations for reconciliation rather than blindly retrying. The existing queue and job timeout remain unchanged (15 + at most 30 + 15 seconds of HTTP timeouts).

The Course AI connection and workspace route only accept `gpt-5-nano` for primary/backup models. Existing Nano configurations require no migration. If a previously saved configuration uses another model, select Nano in AI Workspace before testing. The diagnostic fingerprint is versioned for this feature so previous moderation failures do not masquerade as current verification.

## Reply limit
The original member AI routes used overlapping numeric throttle buckets; polling and session reads could consume the bucket used for paid submissions. Member AI submit, poll, and lesson session routes now use independent named rate limiters. The six-submissions-per-minute route limit and gateway admission guard remain; polling is capped separately at 60/minute per member. Genuine quota limits are not removed. Course-specific errors distinguish feature daily limits (UTC), shared daily (Dhaka), membership cycle, per-conversation and concurrent limits, provider billing/rate limits, and spending budgets.

Check these settings if a genuine quota error remains:
- `/admin/ai/course-assistant-settings`: Daily requests per member (`null` means no additional feature cap; `0` blocks new requests; existing migration defaults to `10`), minimum plan, credit tariff, output limit.
- `/admin/ai/chat-limits`: active Ask AI policy (`feature:ask_ai`), member overrides, daily/cycle/conversation/concurrent allowances.
- AI Workspace: approved Nano pricing, feature/credential/global USD budgets, Responses credential health.
- Member Plan & usage: available AI credits. Pending ambiguous provider requests must be reconciled using the existing administrative workflow, not deleted or reset blindly.

## Deployment
Back up the current project; replace only the changed files or merge the full source archive. No migration or dependency changes. Run `npm run types:check`, `npm run build`, `php artisan optimize:clear`, and `php artisan queue:restart`. Confirm queue workers run the new code. In Course AI Assistant, test the saved connection and send a short lesson question and practice answer. An API key with Responses access is required, along with configured AI budgets and approved Nano price. Do not paste credentials into logs or chat.

## Verification
PHP syntax checks and TSX transpilation passed. Isolated mocked-provider checks exercised all three calls, usage summation, input/output rejection, malformed output, quota/rate-limit errors, timeout handling, wrong-model rejection, and existing PMP/other-feature paths (11 passed). Selected source regression checks: 39/42 passed, with the same three failures reproduced before modification. Added Laravel feature tests for provider calls and independent polling/submission throttles; the full Laravel suite, integrated frontend build, live provider calls and production quota state were not verified in the available environment (missing Composer/vendor, PHP mbstring/database drivers, npm dependencies).
