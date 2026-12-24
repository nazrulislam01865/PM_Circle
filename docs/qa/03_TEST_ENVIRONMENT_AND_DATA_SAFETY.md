# Test environment, personas and data safety

## 1. Environment layers

| Layer | Allowed use | Not allowed |
|---|---|---|
| Static source review | Read routes/config/services/tests; use read-only diagnostics | Dump secrets or private rows |
| PHPUnit local/CI | SQLite in-memory tests, factories, fakes, synthetic data | Pointing at production DB or provider credentials |
| Dedicated staging | Browser/API tests, controlled queue/storage/mail, provider/payment sandbox where approved | Real charges, public destructive cleanup, live unapproved AI generation |
| Production after go/no-go | Only authorized smoke/monitor checks with synthetic test records | Unapproved write/delete, migrations, payment, broad scans or test-data creation |

## 2. Test configuration observations

The archived `phpunit.xml` sets:

- `APP_ENV=testing`
- `COMING_SOON_ENABLED=false`
- `INSIGHTS_ENABLED=true` for test coverage (individual tests can switch it off)
- SQLite `:memory:` database
- array cache/session/mail
- synchronous queue
- isolated config and route cache paths
- disabled monitoring services such as Pulse/Telescope/Nightwatch

This configuration applies to PHPUnit. It does **not** guarantee that arbitrary Artisan commands use SQLite. The archived root instruction warns that local config may be cached and a different DB may be selected outside PHPUnit. Inspect the effective connection before any database-writing Artisan command. Do not run seed, migrate, fresh, rollback or destructive Artisan tasks on an unknown target.

## 3. Runtime prerequisites and commands

`composer.json` requires PHP `^8.3`. Verify `php -v`, `composer --version`, `node --version`, and npm/package-manager version before testing. Do not use an older local PHP binary as a workaround.

Project scripts:

```bash
npm run check
npm run types:check
npm run build
composer lint:check
composer types:check
php artisan test
composer ci:check
```

Run focused suites first. Before `composer test`/`composer ci:check`, inspect their script definitions and the environment effects of the config-clear step. Save command output and exit code.

## 4. Synthetic personas

Create or reuse only dedicated test personas with clearly synthetic identifiers:

- `qa-free-a`: verified, active, onboarded Free member; owns test profile, post, comment, resume draft, interview attempt and course progress as needed.
- `qa-free-b`: separate verified Free member; used for ownership denial and independent quota tests.
- `qa-admin`: authorized test admin; used only for approved administrative checks.
- `qa-guest`: unauthenticated browser/client.
- `qa-paid-sandbox` (optional): non-live Plus/Pro test persona only when plan comparison is relevant and approved.

Use test fixture emails/domains and test phone numbers that cannot reach real people. Do not put production names, emails, phone numbers, CVs, passwords, bearer tokens or payment identifiers in a prompt or report.

## 5. Data setup principles

- Create fixture records through factories/test helpers or approved staging workflows.
- Assign explicit ownership and keep an inventory of created record IDs.
- For uploads, use harmless fixture content, allowed file extensions and controlled invalid variants.
- For community, create distinct public, members-only and anonymous posts; use fixture media and capture only test IDs.
- For profile/resume, create a fictional CV and never fetch real member content.
- For AI, use provider fakes or stubs. Inspect request rows/usage counters only in test DB or synthetic staging workspace.
- For billing, use fake or provider sandbox gateways; ensure no live configuration is present.
- For Daily Challenge, freeze/advance the test clock intentionally in Asia/Dhaka and record the exact ISO timestamp + local date under test.
- For cleanup, use exact IDs, backup artifacts and restore proof. Never select rows for deletion based on a broad query at execution time.

## 6. Route and URL handling

The application may be mounted under `/home` when the launch gate is enabled. Derive actual paths from named routes and `ApplicationPath`; do not assume a route returning 404 at `/dashboard` proves the feature is absent. Verify both logical route and mounted URL. The payment webhook and `.well-known/passkey-endpoints` are deliberately outside the app mount.

`INSIGHTS_ENABLED` may redirect `/insights` toward `/newsroom`; check the current flag before treating this as failure.

## 7. Prohibited operations without separate authorization

- No production database mutations, deletion, truncation, fresh migration or restoration.
- No production deployment, rollback, DNS/CDN/WAF change or feature-flag change.
- No live payment checkout, charge, refund, subscription change or AI refill purchase.
- No unapproved real AI provider call or external provider credential testing.
- No sending real email/SMS to people outside the approved test channel.
- No full-repository secret dump, credential echo, raw HTTP authorization capture or production log export.
- No data exposure test using real users' CVs, profile details or private messages.
- No destructive load test, denial-of-service test or third-party probing.

## 8. Evidence handling

Evidence must be sanitized. Use test IDs and route names, not real person identifiers. Screenshots must not show browser password managers, personal notifications, real emails, secret keys or unmasked tokens. API output should include only relevant status/field assertions. Store the evidence path in the tracker; do not commit sensitive test artifacts.
