# Local-only member password login

This optional development setting skips the member email OTP challenge only when Laravel is running in the `local` environment and the explicit setting is enabled. It does not change production, administrator login, registration verification, account eligibility, password checks, or configured authenticator 2FA.

In your existing local `.env` (do not replace or upload it), set:

```dotenv
APP_ENV=local
PMC_LOCAL_PASSWORD_LOGIN=true
```

Run `php artisan optimize:clear` and `npm run build` (or use the normal local Vite development server). Open `/login` and sign in with the existing verified member's email and password. The OTP method selector is hidden when local password login is enabled.

To restore the normal email OTP login, set `PMC_LOCAL_PASSWORD_LOGIN=false` and run `php artisan optimize:clear`. The setting defaults to false. Do not set a production instance to the local environment, deploy this local-only package, or commit your local `.env`. No migrations are needed.

Verification: PHP lint and the auth registration static regression suite passed. Runtime Laravel authentication tests and frontend compilation require the project's dependencies, which are not included in the supplied archive.
