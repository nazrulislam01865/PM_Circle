# PMwaypoint — optional Google signup profile import

This full release extends the previous Google callback/profile ZIP. It requests optional date of birth and gender permissions **only when the visitor explicitly starts Google signup**. Normal Google sign-in and account linking still request the original basic scopes and do not call the People API. A returning member using the signup button will not have their local profile replaced.

## 1. Configure Google Cloud
1. Open the Google Cloud project containing the existing OAuth web client.
2. In **APIs & Services → Library**, search for **Google People API**, then enable it.
3. Open **Google Auth Platform → Data Access** and add the two narrow read-only permissions:
   - `https://www.googleapis.com/auth/user.birthday.read`
   - `https://www.googleapis.com/auth/user.gender.read`
4. Review the consent screen, privacy policy, permitted audience, and Google verification requirements. Keep the application's intended testing accounts authorized while testing. Complete required verification before enabling the scopes for public production users.
5. Keep the existing OAuth client's exact callback URI. No new callback or API key is required.

Official documentation: [People API people.get](https://developers.google.com/people/api/rest/v1/people/get), [OAuth scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification).

## 2. Enable after consent configuration is ready
The feature defaults OFF, so an existing deployment continues to sign in normally until the administrator deliberately enables it. Preserve the live .env, especially all secrets. Example:

```dotenv
APP_URL=https://pmwaypoint.com
COMING_SOON_ENABLED=true
GOOGLE_AUTH_ENABLED=true
GOOGLE_REDIRECT_URI=https://pmwaypoint.com/home/auth/google/callback/
GOOGLE_SIGNUP_PERSONAL_IMPORT=true
```

Use the same exact Google Cloud callback value, including its trailing slash. Keep existing GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. From the Laravel project root, using your normal deploy/service-account workflow:

```bash
php artisan config:clear
php artisan route:clear
php artisan config:cache
php artisan route:cache
```

There is no new database migration or frontend rebuild for this change. Client and SSR assets are unchanged; the existing form already accepts editable personal field suggestions.

## 3. Expected behavior
- A new Google signup: the user can consent to the two optional permissions. The server exchanges the OAuth code and authenticates the Google identity as before, then reads only the applicable, granted profile fields via the fixed `people/me` resource, restricted to the signed-in profile source.
- Full valid birthday and supported Male/Female gender values become editable suggestions. Missing, partial, conflicting, unknown, custom, or invalid values remain unfilled for manual entry. API errors and timeouts do not stop valid identity-based registration. A declined optional scope does not cause the server to request that field. If the entire expanded consent is cancelled, deliberately clicking Google signup again once uses only the original basic scopes.
- Only expected, validated suggestions are kept in the temporary verified signup session. Raw Google profiles and access/refresh tokens are not stored. Existing members' data is not overwritten.
- Terms acceptance, mobile verification where configured, existing profile validation, plan selection, and subsequent dashboard routing remain intact. Users starting from Google sign-in instead of the signup button keep the basic flow and can enter any missing details manually.
- Disable immediately if needed by setting `GOOGLE_SIGNUP_PERSONAL_IMPORT=false` and rebuilding the config cache. This restores the original basic scopes without changing the account or callback.

## 4. Verify with a test user
Confirm a new consenting test user sees the available fields prefilled, can edit them, and must still accept terms. Confirm a user declining optional scopes can type the fields and finish registration. Confirm an already-linked, onboarded member can sign in directly (after MFA when applicable). The package QA uses simulated Google responses, not a real credential; actual consent and Google Cloud approval must be confirmed in your project.

## QA
25 focused Laravel tests passed in both routing modes (664 assertions per mode). Tests exercise scope gating, full and partial grants, manual retry, provider failures/timeouts, valid and invalid profile data, editing, no raw token persistence, and the existing auth safeguards.

Compiled browser QA at 390px and 1440px passed for granted permissions and declined optional scopes. Full matched PHP regression: 1,191/1,243 passed, 27,170 assertions; the original 42 failures, four errors and six skips were unchanged by identity, with eight additional passing tests. The prior source and compiled assets are preserved except for the listed targeted backend/configuration, tests, and documentation.
