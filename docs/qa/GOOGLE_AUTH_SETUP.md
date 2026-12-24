# Enable Google sign-in and sign-up

The feature is disabled by default. Existing email/OTP, password, mobile verification, legal acceptance, account roles and membership workflows are preserved. No Google client credentials are included in this ZIP.

## 1. Configure Google Cloud

1. Sign into the [Google Cloud Console](https://console.cloud.google.com/) and select your PMwaypoint project.
2. Open **Google Auth Platform** and configure Branding, Audience, and Data Access. Set the support/developer contact, application name, and authorized domain. For testing, add the test account(s) if the app is restricted to testing; do not publish before confirming consent and ownership requirements.
3. In **Clients**, create an OAuth client of type **Web application**. Add the exact authorized redirect URI corresponding to the application's mounting mode:
   - Launch mode (`COMING_SOON_ENABLED=true`): `https://pmwaypoint.com/home/auth/google/callback`
   - Standard root mode: `https://pmwaypoint.com/auth/google/callback`
   - Local isolated testing uses your own locally configured `APP_URL` and mode, e.g. `http://localhost:8000/auth/google/callback` only when served at that exact origin.
4. Store the Client ID and Client Secret securely. Never paste the secret into frontend code, public repositories, screenshots, generated configuration archives or chat. Only the `openid email profile` scopes are requested. No refresh or provider access token is stored.

Google instructions: [Web server OAuth flow](https://developers.google.com/identity/protocols/oauth2/web-server), [OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect), [verified email and authoritative account guidance](https://developers.google.com/identity/sign-in/web/backend-auth).

## 2. Configure the application on an approved staging environment first

Preserve the existing environment, database, uploaded files and secrets. Before migrating, take a secure database backup and verify a rollback plan. The new migration(s) are additive. Do not change `APP_KEY` or overwrite `.env`.

In the application server's existing private `.env`, set only the required Google values:

```dotenv
APP_URL=https://pmwaypoint.com
GOOGLE_AUTH_ENABLED=true
GOOGLE_CLIENT_ID=your-google-web-client-id
GOOGLE_CLIENT_SECRET=your-secret-from-google-cloud
```

Use the actual verified staging origin instead of the production domain during staging. Keep secure session-cookie settings with `SameSite=Lax` (the callback is a cross-site top-level GET) and HTTPS in production. Inspect or configure nginx logs so callback query parameters containing state/authorization code are not written to access logs; use a path-only access-log format or deny query-string logging for OAuth callback paths, retaining ordinary request-status monitoring. Do not share secret-bearing logs.

After authorized deployment of the reviewed source and backing up staging, run as the appropriate deployed application user from the project directory (adjust PHP binary and owner only for the real host):

```sh
composer install --no-dev --optimize-autoloader
# Verify pending migrations and approve the staging migration before applying it.
php artisan migrate:status
php artisan migrate --force
php artisan config:clear
php artisan route:clear
php artisan view:clear
php artisan config:cache
php artisan route:list --name=google
```

Use the included rebuilt frontend assets or rebuild with the existing locked Node/Vite workflow. Restart/reload the application's workers according to the established deployment runbook. This document does not perform those actions or enable Google in production.

## 3. Verify

- Google disabled or credentials absent: no Google button; existing sign-in/sign-up works.
- Enabled: both entry buttons open Google. Cancel or reject returns safely without creating/signing in a user.
- New authoritative verified Google Gmail or Workspace identity: continue through required personal/legal/mobile/plan stages, with existing Free policy. No separate Google login password is required; the application's email reset flow remains available if the member needs to establish a password.
- Existing unlinked email: sign in normally first, then explicitly connect the Google identity in Security (recent password confirmation required). Do not auto-link merely matching emails; admin/staff cannot use member Google sign-in. Existing configured MFA is preserved.
- Real Google callback should be tested with an approved low-privilege synthetic account only. This package's local tests use a simulated Google token/UserInfo endpoint response, not a real credential or paid/production request.
- To disable, set GOOGLE_AUTH_ENABLED=false and refresh the config cache on the approved host. Existing email/OTP/password sign-in remains available. Existing linked account identifiers remain stored.
