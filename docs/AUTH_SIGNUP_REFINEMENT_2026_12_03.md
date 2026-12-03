# PMWaypoint authentication refinement

Source: Archive 5(4).zip and PM_Circle_Design_Guidelines (1)(5).html.

- Removed the five requested explanatory notices, leaving resend cooldowns, expiry handling and actual authentication intact.
- Mobile registration accepts Bangladesh numbers only, including on the server. Existing account phone settings are not changed.
- Account creation requires first name, last name, Male/Female gender, and a valid, non-future birth date. The existing account preferences store the personal data. Both staged and direct Fortify account creation enforce gender and date of birth.
- Removed professional and certification entry and associated master-data queries from signup. Existing role, experience, organization, industry, certifications, and resume are preserved. Optional resume upload remains quarantined and private.
- Login shows specific field errors, generic credential-failure messages, and a styled alert. Do not reveal whether an account exists, is disabled, or is an administrator. Admin authentication remains at /admin/login.
- Form fields, dropdowns, labels, buttons and error typography use the existing shared Inter/control tokens. The auth heading keeps the approved prototype's central V8 size. No global font changes.

## Verification
24 targeted Node regression tests passed; broader combined run passed 27/28. The remaining failure is pre-existing `pm-admin.css` line-height:0, which was not changed. PHP lint, TSX transpilation and CSS parsing were successful. Laravel feature tests were added/updated but cannot run without Composer dependencies. Production frontend build, full type-check, live OTP, and visual browser parity were not verified in this environment.

## Deployment
No new database migrations or dependencies. Apply source changes, run `php artisan optimize:clear`, `npm run build` and the relevant Laravel tests using a test database. The full archive retains the input archive's existing public/build files; they are not rebuilt and must not be used as updated frontend assets. Keep current SMS and email configuration. Existing administrator accounts should use `/admin/login`; do not disable authentication checks to work around member eligibility errors.
