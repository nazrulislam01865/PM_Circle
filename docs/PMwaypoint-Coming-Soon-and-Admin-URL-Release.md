# PMwaypoint — root entry and admin URL release

**Source:** the supplied `Archive 3(5).zip`. This release changes browser entry/routing only. Existing user data, subscribers, payment records, roles, permissions, plan settings and AI credentials are not migrated or changed.

## Public entry

```dotenv
APP_URL=https://pmwaypoint.com
COMING_SOON_ENABLED=true
COMING_SOON_REDIRECT_HOME=true
```

`GET` and `HEAD /` now send a temporary, non-cached HTTP 302 to `/home`. The countdown is not displayed. The `/home` mount stays enabled; its public/member pages, Google callback and shared machine endpoints remain in place. Retain `COMING_SOON_ENABLED=true`: switching that flag off would change the mount. To restore the Coming Soon screen, set only `COMING_SOON_REDIRECT_HOME=false`. Existing launch subscribers and the admin countdown settings remain intact. The prelaunch `noindex` policy is unchanged by the temporary redirect.

## Administration routes

| Screen | New path |
|---|---|
| Admin entry | `/home/pmwayadmin` (redirects to the dashboard or sign-in) |
| Sign in | `/home/pmwayadmin/login` |
| Dashboard | `/home/pmwayadmin/dashboard` |
| Newsroom admin | `/home/pmwayadmin/newsroom` |
| AI management | `/home/pmwayadmin/ai` |
| Other admin screens and actions | `/home/pmwayadmin/...` (existing suffixes) |

Old `/home/admin/...` endpoints are intentionally retired. Internal logical keys and named routes (`admin.*`) remain stable for permission checks, saved notifications, existing settings and menu links. Shared member/admin two-factor challenge stays at `/home/two-factor-challenge`; it keeps the existing authentication pipeline. Admin MFA completion now uses the role-aware response to land on `/home/pmwayadmin/dashboard` while preserving the shared challenge and JSON 204 behavior. The custom prefix is not a substitute for strong passwords, MFA, authorization, CSRF or throttling.

## Deployment notes

Deploy the full source and matching newly compiled client/SSR assets together. Do not overwrite the VPS `.env`, storage or database. For existing production config/route caches, clear and rebuild them as part of the normal deployment process, then restart/reload PHP, SSR and workers where applicable. Refresh older browser sessions once because old admin URLs have been retired. Do not set APP_URL to `/home`; Google OAuth's registered callback remains `/home/auth/google/callback` in mounted mode. No database migration is introduced by these routing changes; still check previous pending migrations before deploying.

After deployment, verify HTTP redirects, administrator sign-in and MFA, administrator dashboard/Newsroom navigation, ordinary member login, and that old admin routes no longer resolve. Nothing in the archive deploys itself.

## Website translation QA fixes

Translation configuration is under **AI Management → Website translation** (`/home/pmwayadmin/ai/translation`). The selected central AI credential, provider and model are not hardcoded. The connection picker is available to an administrator or delegated staff member with the existing `ai_workspace.manage` permission. View-only staff cannot change the configuration. A deliberate Test connection verifies the selected **primary** provider, not a backup; it validates a real target-language result. Real translation generation can still use the configured backup according to the existing policy and spending limits. Provider usage stays in the existing metered AI ledger.

Saved verification records are tied to the exact provider, model and credential revision. After changing a credential/model or deploying this revision over an older unfingerprinted test history, run a fresh explicit connection test before activation. Already translated text remains available even when generation is switched off.

The shipped English/Bangla dictionary covered 5,817 of 5,841 fixed-text entries (99.59%) in the fresh isolated QA configuration. Missing texts remain English rather than calling the AI for visitors. Newly generated fixed translations are a developer/deployment task: `php artisan translation:static bn --dry-run` counts missing text without API calls; `php artisan translation:static bn --limit=24` is a metered operation and must be run only after the central configuration is verified, then rebuild/deploy both frontend bundles. The actual missing count depends on the deployed content/settings and can change; use the dry run first. No live provider calls or production changes were made as part of QA.
