# PMwaypoint — Google sign-in callback and registration profile

## Root cause
The preceding ZIP correctly registered the member Google callback at `/home/auth/google/callback` in mounted mode, but it always generated that named route without a final slash. The supplied Google Cloud redirect URI ended in `/`. Google requires exact matching of redirect URI spelling, including a final slash; the previous implementation did not consume a callback environment setting. A read-only live authorization entry check before this correction returned a redirect URI without the slash, and both callback path forms reached Laravel (302 to member login when no valid OAuth state was present). The custom administrator prefix was not the cause.

## Configure the production application
Use the following in the **existing private server `.env`**, preserving your own existing credentials. Do not copy secrets into source control or into a ZIP.

```dotenv
APP_URL=https://pmwaypoint.com
COMING_SOON_ENABLED=true
GOOGLE_AUTH_ENABLED=true
GOOGLE_CLIENT_ID=<your existing client ID>
GOOGLE_CLIENT_SECRET=<your existing client secret>
GOOGLE_REDIRECT_URI=https://pmwaypoint.com/home/auth/google/callback/
```

Google Cloud → Google Auth Platform → Clients → the Web application OAuth client → Authorized redirect URIs: register **the identical** `https://pmwaypoint.com/home/auth/google/callback/` string. If you prefer the no-slash variant, set **both** Google Cloud and the `.env` to `https://pmwaypoint.com/home/auth/google/callback`. The new backend honors either exact same-origin, actual named callback form. Leave the override blank to retain the route-generated no-slash default. `GOOGLE_CALLBACK_URL` and `GOOGLE_REDIRECT_URL` are accepted as fallback aliases if the canonical setting is absent; keep only one active value. A wrong origin, path, prefix, scheme, port, query or fragment is rejected and hides Google sign-in instead of sending credentials to an unrelated destination. `APP_URL` must be the origin only, not `/home`.

After deploying the updated PHP/config files, rebuild Laravel configuration and route cache in the normal release process. For example, from your production project directory as the established web service account:

```bash
php artisan config:clear
php artisan route:clear
php artisan config:cache
php artisan route:cache
```

Safe diagnostic (prints no client secret):

```bash
php artisan tinker --execute='dump(["enabled" => \App\Support\GoogleMemberAuth::enabled(), "callback" => \App\Support\GoogleMemberAuth::enabled() ? \App\Support\GoogleMemberAuth::callbackUrl() : null]);'
```

Verify the printed callback matches Google Cloud exactly, then start a new login or signup. OAuth transactions opened before changing the callback are intentionally discarded to avoid using the authorization code with a different URI. The authorization request and token exchange use the same validated URI; PKCE, state consumption, account-linking safeguards, MFA, and administrator exclusion remain unchanged. No new database migration or frontend rebuild is needed for this correction because only PHP and configuration changed. Previous migrations and ordinary deployment checks still apply.

## Registration information
Google's existing `openid email profile` scopes can provide verified email and name components. The server now keeps the returned given/family names as bounded, editable suggestions only during the verified signup session and passes them into the existing Personal Information form. If only a display name is available, use it as an editable suggestion; no name is invented when a part is absent. No automatic changes are made to existing linked-member names. Gender/date of birth are not supplied by the current identity scopes; the user supplies them, accepts the terms and follows the existing verification/plan onboarding. The optional remote picture is not imported automatically. The optional People API extension in the later release is documented in [Google People API setup](PMwaypoint-Google-People-API-Setup.md); basic sign-in remains unchanged. The QA results below describe the original callback-only release.

## QA
- Live pre-fix redirect inspected without following the request to Google: exact missing slash confirmed; no sign-in or live account access performed.
- 17 Google Laravel tests in each of unmounted and mounted `/home` modes, 477 assertions each, with fake provider responses and no live calls. Covers both exact callback forms and token exchange, invalid overrides, changed settings during a pending flow, prefilled and editable names, optional/malformed claims, existing member identity, account linking, PKCE, MFA, legal profile and plan flow.
- Production-style config and routes cached in isolation; both callback path forms matched the named route, emitted callback URI included the configured slash, PKCE S256 and `/home/pmwayadmin/login` unchanged.
- Final PHP full regression: 1,183/1,235 passed (26,983 assertions). Compared with exact preceding release 1,176/1,228 passed, same 42 failures, 4 errors and 6 skipped by exact identity; all seven additional tests pass, no new failures. The front-end source and every compiled asset remain byte-identical to the previously verified archive.

- Compiled browser signup verified at 390px and 1440px: real local authorization redirect intercepted before any Google call, exact callback, first/last names prefilled and editable, gender/date/consent remain unfilled, no uncaught browser errors.
