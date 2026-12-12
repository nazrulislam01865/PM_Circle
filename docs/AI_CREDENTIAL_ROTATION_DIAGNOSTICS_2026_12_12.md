# AI credential rotation diagnostics

Source: Archive 4(3).zip. Targeted patch; no dependencies, migrations or credential data changes.

## Findings

Rotation tests the replacement secret with the configured paid generation operation before updating the encrypted credential. This is intentional and is retained. The actual live upstream error was not available in the archive. Several distinct conditions previously returned the same generic rate-limit message: newer provider billing/spend-limit codes, a cached rate-limit cooldown, local provider concurrency exhaustion, and local admission-store failure.

## Changes

- Central error classification recognizes explicit credit balance, organization/project/key spend, and organization usage quota errors as billing/quota failures. Their allowlisted reasons are retained in cooldown state rather than converted to a generic rate-limit error.
- Transport-generated rejections carry a local admission reason. Credential diagnostics distinguish busy slots, cache admission failures, and cached provider cooldowns from actual provider HTTP 429. Runtime HTTP status and existing retry contracts are unchanged.
- Text, image and resume credential diagnostics share 429 classification; existing other operation-specific rejection handling remains.
- Safe rejection logging includes the credential reference, feature, model, internal request ID, allowed quota reason, HTTP status, Retry-After duration and provider request ID when available. No secrets, raw provider messages, or raw request headers are logged. No extra paid tests or automatic retries are introduced.
- Local capacity/cache failures do not overwrite persisted credential verification health. Rotation still requires successful operation verification, preserves the current key on failure, and retains existing budget, concurrency, cooldown, encryption, and reconciliation safeguards.

## Operational verification

Check OpenAI organization/project billing, usage and key limits, model permissions and request/token rates. Keys sharing an organization/project can share limits. Do not clear cooldowns or bypass verification simply to activate a replacement.

After installing the patch, attempt rotation once and inspect the safe log message `AI credential diagnostic rejected` if the diagnostic is rejected. If the pre-existing cache cooldown blocks a new test, no new provider call is made; inspect the earlier `AI provider admission blocked` entry and honor its retry time. A missing diagnostic log does not establish that the provider was contacted.

## Tests

- PHP syntax checks for 7 changed PHP files.
- 27 standalone policy checks: `php tests/Regression/AiHttpPolicyCheck.php`.
- Isolated TypeScript type check for connection presentation and JSON parse.
- Added Laravel HTTP-fake tests for project quota, local capacity and original-key preservation on failed rotation. Full Laravel suite not run: archive has no Composer vendor directory. No live API request was sent.

Deployment: extract patch from project root, clear caches, run typecheck/build, run the relevant feature tests in a test database, and restart queue workers after deployment. No migration required.
