# Authentication and registration V8

Based on the supplied V8 prototype and centralized design guideline. Shared production branding, footer, legal links, recovery and membership pricing are retained. No prototype demo controls, sample login credentials or simulated success screens are added. The previous removal of the login tagline is retained.

## Configuration before rollout

- Member password + email OTP and passwordless email OTP are required; the former `PMC_MEMBER_EMAIL_LOGIN` switch is no longer used. Verify the existing email transport and member email verification timestamps before rollout. Existing administrator authentication is unchanged. Use E2A or a real Laravel mail transport, not log, array or the current log-backed failover mailer.
- `PMC_SIGNUP_VERIFICATION_MODE=email`: real registration email verification. Production does not accept the local-only verification modes.
- `PMC_SIGNUP_MOBILE_VERIFICATION=false` (default): optional mobile step until a real SMS provider is configured. To enable the four-step flow, configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID`, then set the mobile flag to `true`. Never commit credentials. Test delivery, invalid/expired codes and provider failures on staging.
- Existing authenticator-based two-factor verification, password recovery, private resume storage, legal consent and dynamic membership terms remain in place. The login completion redirects to the real intended destination.

No database migration or new package is required. Run `php artisan optimize:clear`, `npm ci` if needed, `npm run build`, and production `php artisan config:cache` after updating settings. Deploy frontend and backend together.

## Verification

Run `php artisan test --filter=MemberEmailLoginTest` and `php artisan test --filter=SignupMobileVerificationTest` plus the existing authentication/onboarding/billing suite against a disposable test database. New integration tests are included but not executed in the artifact environment, which lacks installed Laravel dependencies and database drivers. Static regression and browser layout fixtures do not establish production security or exact visual parity. No live OTP email or SMS was sent.
