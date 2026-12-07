# PMwaypoint Phase 3 — implementation and validation

Source: Archive 4(2).zip; approved implementation specification, pages 8–9 (C-01/C-02), 12–14. Scope: guest homepage only, with a live page-availability gate for covered routes. No UI, dependencies, queue topology or production deployment changes.

## Run the automated validation (local Mac)

Apply the changed-files patch over the latest project, preserving `.env`, vendor, node_modules and Git. Stop the local server and queue workers connected to the test DB. The existing `pmwaypoint_phase12_test` database is disposable: the runner uses `migrate:fresh` against that exact local DB under `pmwaypoint_tester`. **Do not run it if that database contains valuable data.** Preflight also checks local Redis and refuses if the test database has existing user/post/event records. No production DB, global Redis flush, or edits to `.env` occur. Use Node 22.18+ as required by installed dependencies; Node 22.16 can run the source tests with `--experimental-strip-types` but is not sufficient to guarantee the project build.

```bash
cd /Applications/XAMPP/xamppfiles/htdocs/laravel/PM_Circle
bash scripts/phase3/validate.sh > phase3-validation.txt 2>&1
status=$?; tail -n 50 phase3-validation.txt; echo "Validation exit status: $status"
```

Upload `phase3-validation.txt` for review. Exit zero and the final COMPLETE line require all selected checks and test DB reset to pass. The runner stops at the first failed command and attempts a guarded reset in its exit trap; a killed process or failed reset may leave synthetic data, in which case do not use that DB for normal application work until reviewed. It does not install dependencies or change your environment. It generates/removes an isolated PHPUnit XML; all test settings are process scoped. The earlier test database is reused intentionally rather than requiring creation of another DB. Restore your original development DB settings manually if your normal `.env` is still pointed at the disposable test database.

The suite runs the Phase 1/2 PostgreSQL regression anchors plus moderation and profile access; a real-Redis feature case covering warm SQL, partial reload, raw mutations, privacy, moderation, publication, expiry, rollback, audience isolation, empty hits, stale builder conflict, lock contention and simulated cache/data failures; 30 populated cold/warm-comparison requests per phase (one cold + 30 warm), using the earlier 147,300-row synthetic fixture; a real Redis process burst (16 simultaneous workers by default; `PHASE3_BURST_WORKERS=100 bash scripts/phase3/validate.sh` on a suitably provisioned staging machine); Redis read latency; SQLite compatibility for the new feature case; source-level frontend regression; TypeScript and build. Use the report's actual results, not expected results. The process burst exercises the cache algorithm, not 100 full HTTP requests. The full mixed 1,000-active-user test is still a separate release gate.

## Design and security

The additive migration creates five authoritative generation rows (configuration, courses, posts, identity, events). PostgreSQL statement-level triggers cover normal and bulk writes including delete/truncate and relevant column updates. SQLite uses row-level triggers for local compatibility. Version changes and writes commit or roll back together. No Redis invalidation callback is needed for Phase 3 keys. A new migration epoch prevents reuse after a fresh migration. A restore of an older database snapshot requires a new cache prefix/epoch before serving traffic.

Guest full warm path targets two application-data SQL statements: live primary page visibility and all five generations in one primary read. Configuration/preview data is read using versioned array-only keys. The version incorporates relevant dependencies, deployment environment, configured URL, locale, email verification policy and server-derived variant. Posts also depend on identity and configuration; member selection depends on configuration. Only guest homepage safe GET/HEAD requests use shared cache; admin/member requests and in-transaction reads stay live. No session, CSRF, user-specific reaction, private documents or HTML is cached. Existing published post identity behavior is unchanged; profile field privacy and profile navigation are resolved by the original serializers. Existing media authorization remains live. Guest reads use a request-start authoritative version; concurrent requests overlapping a committed mutation can have an earlier snapshot, but a new request after commit cannot use that generation. A miss checks the version again before returning/publishing; a conflict degrades instead of populating the current generation with stale data.

TTL: course/member 180s, posts 25s, events 60s capped by earliest event start, minus bounded jitter. Configuration retains existing per-service TTL (60–3600s). Counts only may lag until TTL; publication, archiving, anonymity, status, privacy and section rules use immediate transactional generation changes. Versioned old keys expire naturally. Configuration reads may fall back to direct bounded reads; optional preview misses/Redis errors/lock timeouts degrade to the existing empty section rather than launching a DB stampede. Visibility uses a live primary read and does not use Redis fallback. If the primary DB is unavailable, visibility fails closed. A full Redis outage affecting session/queue infrastructure is outside this optional cache fallback. Homepage cache uses a dedicated connection/store to the existing Redis cache DB, 250ms connect/read timeouts, no retries, no new Redis server. The lock wait target is 100ms excluding Redis network I/O; lease 30s, tune against measured rebuild p99. In-flight builders recheck generation, and locks are released by owner. Log metadata only, no private payloads or bindings. Metrics off by default.

Tradeoffs: cold misses incur extra generation checks, so the proposed <=10 cold target may not be met; measure and document the actual exception. Generation writes add contention to content/identity mutations, so monitor DB lock waits and deadlocks in staging. Existing engagement counters are not versioned per reaction/comment write; bounded TTL is used. The migration is additive and requires review/approval before production; no permanent performance index is added. No guarantee of 0–2 SQL or concurrency until the runtime test passes.

## Staging activation / rollback

Keep `PMC_HOMEPAGE_CACHE_ENABLED=false` until the migration and automated runtime checks pass. Review DB backup and lock headroom. Apply the additive migration only on the intended staging DB, using the normal release process:

```bash
php artisan migrate --path=database/migrations/2026_12_07_000001_create_homepage_cache_generations.php --force
```

Set `CACHE_STORE=redis`, `PMC_HOMEPAGE_LIVE_VISIBILITY=true`, `PMC_HOMEPAGE_CACHE_ENABLED=true` in staging `.env`; rebuild config (`php artisan config:cache`), reload the intended PHP workers and validate. Keep live visibility enabled when rolling back preview caching (`PMC_HOMEPAGE_CACHE_ENABLED=false`, `PMC_HOMEPAGE_LIVE_VISIBILITY=true`). This preserves the live security gate. Do not use global `cache:clear` or `optimize:clear` against shared Redis. Keep the additive registry installed on rollback; no destructive migration needed. Legacy keys still used outside the guest homepage retain the existing policies. On source rollback to Phase 2, confirm legacy visibility cache is invalidated in the appropriate namespace before restoring traffic. Production release only after sign-off and capacity/security gates.

## Evidence status

- Implemented: feature-flagged guest caching, primary live gate, transaction generation migration, optional degradation, scoped Redis lock, TTL/event boundary, and test runner.
- Verified here: changed PHP files lint, Bash syntax, 63 targeted source regression tests, SQLite trigger SQL simulation (nine tables, insert/update/delete/rollback and irrelevant-column update), ZIP integrity.
- Not verified here: Laravel PHPUnit runtime, PostgreSQL trigger execution, real Redis burst, measured cache hit rate/SQL budget, TypeScript/build, 100-worker staging burst and 1,000-user capacity. Container lacks vendor/node_modules, PostgreSQL/Redis and PDO drivers. No production deploy performed.
- Prior Phase 1/2 measurements remain valid as historical evidence; Phase 3 results must come from the new report.
