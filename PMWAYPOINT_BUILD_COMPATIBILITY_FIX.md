# Build compatibility and runtime directory fix

Based on Archive 2(2).zip. The supplied lockfile pins Inertia React/Core 3.11.0. The existing application uses form.setDefaults; CareerTrendSettings incorrectly called form.defaults in two places. The dropdown key type also admitted the optional boolean custom_schedule. Restrict dropdown keys to string-valued settings and retain the existing persisted-settings comparison.

The supplied Laravel log shows Wayfinder failing in Blade compilation with a false cache path. storage/framework/views was absent, as were sessions and file-cache data/locks. Restore standard Laravel runtime directories with tracked .gitignore placeholders. Do not ship generated bootstrap cache PHP files or local logs.

## Local verification (preserve .env, database and uploads)

```sh
mkdir -p storage/framework/views storage/framework/sessions storage/framework/cache/data storage/framework/cache/locks storage/app/private bootstrap/cache
php artisan config:clear
php artisan view:clear
php artisan wayfinder:generate --skip-database --with-form
npm run types:check && npm run build && php artisan optimize:clear && php artisan queue:restart
```

If VIEW_COMPILED_PATH is explicitly configured, ensure that it points to an existing writable directory on the local machine. No dependency updates, schema changes, or AI business logic changes are required. Use the same installed PHP binary for Artisan and the frontend build's Wayfinder subprocess.

Verification in this environment: 19 focused source regression tests passed; isolated strict TypeScript check of the actual dropdown type and all current call-site keys passed (global TypeScript 5.8.3); runtime directories and placeholders verified. Full TypeScript check, Wayfinder execution, and production build cannot be run here: vendor and node_modules were absent, npm dependencies were not cached and registry DNS failed, Composer and required PHP extensions are unavailable. No live AI calls made.
