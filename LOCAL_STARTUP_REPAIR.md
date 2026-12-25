# PMwaypoint / PM Circle — complete local startup repair

## What was wrong
The uploaded Archive(20261225-154719).zip contained the compiled Vite assets in public/build but no public/index.php and no original public source assets. Laravel's development server requires public/index.php to process requests. The PHP warning and fatal error are missing-file errors, not permissions errors.

## What this release restores
- Original Laravel public/index.php and public/.htaccess, favicon, launch resources, site images, downloads and static error pages from the previous verified PMwaypoint release.
- Original Rajdhani variable WOFF2 font from the user's Rajdhani_Complete.zip package.
- Original homepage CSS build postprocessor, deployment/Docker support files and test suite from the previous verified releases.
- Empty runtime storage directory structure. No live storage files, user uploads, credentials, database dump, caches or dependency installations are included.
- Fresh, matching client and SSR bundles including the homepage CSS optimization.
- All application PHP source, routes, configuration, migrations and both dependency lockfiles from the latest uploaded archive are preserved, including the Course AI centralized connection fix. Only generated route helpers were refreshed by the normal build.

## Install on Mac (existing project)
1. Stop any running local artisan server with Ctrl+C. Back up your project folder and existing local .env, database and application storage. Keep your existing .git, vendor, node_modules, uploaded files and local .env. Do not delete the folder before extracting.
2. Download PMwaypoint-Public-Startup-Repaired-Full.zip into Downloads.
3. Open Terminal and run:

```bash
cd /Applications/XAMPP/xamppfiles/htdocs/laravel/PM_Circle
unzip -o "$HOME/Downloads/PMwaypoint-Public-Startup-Repaired-Full.zip"
test -f public/index.php && echo "Laravel entry point restored"
php -l public/index.php
```

4. If dependencies are already installed and match the provided lockfiles, no reinstall or rebuild is needed to fix the missing file. If dependencies are missing/outdated:

```bash
composer install
npm ci
npm run build:ssr
```

Use PHP 8.4 and a supported Node version (Node 24.11+ recommended for this lockfile). Keep the existing local .env. Do not generate a new APP_KEY for the existing installation. If public/storage is missing, use php artisan storage:link; preserve any existing working link/uploads.

5. Clear only local framework caches and start your server:

```bash
php artisan config:clear
php artisan route:clear
php artisan view:clear
php artisan serve --host=127.0.0.1 --port=8000
```

Open http://127.0.0.1:8000/home with launch mode enabled, or http://127.0.0.1:8000/ with it disabled. Existing .env and database connections must point to your local instance.

No new migrations are introduced by this repair. If you have not already applied migrations from previous releases, handle those separately using your normal backup and migration procedure. Nothing was deployed.

## Evidence
- PHP 8.4.29: public/index.php syntax and Laravel bootstrap passed.
- Isolated SQLite migration and PlanSeeder passed.
- 26 focused Course AI tests, 552 assertions passed.
- npm run types:check and npm run build:ssr passed (client, actual homepage CSS postprocessing, SSR).
- 417 client manifest entries verified; zero missing manifest assets/imports.
- Actual HTTP 200 for homepage, login, register, favicon, Rajdhani font, brand image and 404 static illustration page.
- Actual HTTP 200 for /, /home, /home/login and /home/register with launch enabled.
- Chromium: homepage, login, registration at 390 and 1440 pixels, six successful states, zero captured uncaught errors or local HTTP failures, no horizontal overflow. See docs/qa/local-startup-repair.
- Tests used an isolated local database and no live AI credentials. Production and the user's Mac were not accessed.
