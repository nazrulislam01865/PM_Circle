# PMwaypoint error pages

The nine approved prototypes are implemented as accessible, responsive HTML. The original right-hand illustrations are extracted from the supplied references; the logo is the project's actual brand artwork, not the logo baked into the prototype. The central Inter/system font stack is used without requiring an external font during an outage. The desktop card retains the prototype composition; narrow screens stack the art and full-width actions. No database migration or new dependency is required.

## Architecture

- `resources/views/errors/catalog.php` contains the nine titles, messages and actions. `data.php` maps actions to safe GET destinations, and `panel.php` / `document.php` are the reusable standalone template. The nine tiny Laravel view entry points use that template. Laravel retains original status codes, exception headers and standard JSON/API response handling. No internal exception detail is rendered in these views. Debug mode remains available in development.
- `app/Support/ErrorPages.php` reads only a local public branding snapshot, with the actual bundled symbol as fallback. The error request does not query PostgreSQL or Redis, and does not invoke Inertia shared props. Existing admin branding updates refresh the snapshot; use the explicit sync command after deploying this update for the first time. Snapshot contains public name, local logo URL and logo mode only. It is written atomically, and a failed snapshot refresh does not reverse a committed branding update.
- Normal Inertia exception responses use the lightweight `resources/js/pages/errors/Status.tsx` page, with the same catalog, illustrations and stylesheet. Existing specialized 429 form redirects are retained. For Nginx-generated errors when PHP is unavailable, the static HTML is shown on a normal browser request; an already running Inertia visit may show the static response in its built-in error modal.
- `resources/css/pm-design-tokens.css` contains central error roles, and `resources/css/pm-error-pages.css` contains the shared layout. `php scripts/errors/build.php` projects only required light tokens and generates `public/errors/theme.css` plus nine static documents. Re-run the generator after changing the catalog, shared markup or tokens. No Vite, external network, or application startup is needed to generate these static files. Keep generated files committed.
- `public/errors/recovery.js` enables local retry and safe same-origin back links for static fallback documents and optionally reads the public branding snapshot. There are no automatic retries or form resubmissions.
- `deploy/nginx/pmwaypoint-errors.conf` is a server-block include. It uses internal error targets with the original status and keeps PHP-generated JSON/API responses intact by leaving `fastcgi_intercept_errors` off. Server-generated gateway responses use HTML (including when an upstream API is entirely unavailable).

## Local validation / deployment

In the updated project, with the existing dependencies and environment installed:

```sh
php scripts/errors/build.php --check
php tests/Regression/ErrorPagesCheck.php
php artisan test --filter=ErrorPagesTest
npm run build:ssr
```

Use `npm run build` instead if SSR is disabled. The source archive includes the prior compiled assets, so rebuild before deployment. Use the existing compatible Node version for the project. Deploy the new source, public assets and manifest together, including the SSR bundle if enabled. On the server:

```sh
cd /var/www/pm-circle
php artisan optimize:clear
php artisan errors:sync-branding
php artisan view:cache
```

The existing `public/storage` symlink must point to `storage/app/public`, and the PHP-FPM user needs write access to `storage/app/public` for the branding snapshot. If missing, create the existing project's storage link with `php artisan storage:link`. Do not delete or overwrite existing branding files. Restart the existing SSR service using its actual process-manager configuration if SSR is enabled.

For true Nginx-generated gateway errors, back up the active virtual-host file, then add the following **inside** the PMwaypoint HTTPS `server { ... }` block:

```nginx
include /var/www/pm-circle/deploy/nginx/pmwaypoint-errors.conf;
```

Merge/remove conflicting existing error_page declarations and locations rather than duplicating them; keep `root /var/www/pm-circle/public;` and `fastcgi_intercept_errors off;` in the existing configuration. Review `nginx -T`, run `nginx -t`, and only then reload Nginx (`systemctl reload nginx`). No server changes were made here. Do not stop PHP-FPM on production to test; exercise gateway failures in staging. Check a missing URL for HTTP 404 and the correct custom document. The local Nginx test verified all nine status mappings, including 502 from an actual unavailable upstream; 504 was simulated using a 504 response. Laravel feature tests and the full Vite build require project dependencies not present in the submitted archive and must be run before production deployment.

If using Laravel maintenance mode with a pre-rendered error page, use `php artisan down --render=errors.503` only during an approved maintenance window; `php artisan up` restores normal service. For normal maintenance mode, Laravel's exception handling picks up the custom 503 view.
