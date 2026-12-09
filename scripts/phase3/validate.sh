#!/usr/bin/env bash
# Runs the entire targeted validation sequence; only the disposable local DB is reset.
set -euo pipefail
cd "$(dirname "$0")/../.."
ROOT="$PWD"
export APP_ENV=testing DB_CONNECTION=pgsql DB_DATABASE=pmwaypoint_phase12_test DB_USERNAME=pmwaypoint_tester DB_URL=""
export CACHE_STORE=redis CACHE_PREFIX="pmwaypoint_phase3_test_$(date +%s)_$$" SESSION_DRIVER=array QUEUE_CONNECTION=sync MAIL_MAILER=array
export APP_CONFIG_CACHE="bootstrap/cache/config-phase3-validation-$$.php" PMC_HOMEPAGE_CACHE_ENABLED=false PMC_HOMEPAGE_LIVE_VISIBILITY=false PMC_DEMO_CONTENT_ENABLED=false
export PHASE3_TEST_REDIS=1 PM_AI_ENABLED=false PM_AI_EDITORIAL_ENABLED=false BROADCAST_CONNECTION=null
if [ ! -f vendor/autoload.php ] || [ ! -f vendor/bin/phpunit ]; then echo 'Install locked Composer dependencies before validation.'; exit 1; fi
if [ -e "$APP_CONFIG_CACHE" ]; then echo 'Unexpected cached config; refusing to run.'; exit 1; fi
CONFIG=$(mktemp "$ROOT/.phase3-phpunit.XXXXXX")
GUARDED=0
cleanup() {
    status=$?
    trap - EXIT
    rm -f "$CONFIG"
    if [ "$GUARDED" = 1 ]; then
        echo '===== RESET DISPOSABLE TEST DATABASE TO MIGRATED BASELINE ====='
        if ! CACHE_STORE=array php -r 'require "vendor/autoload.php"; $app=require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); require "scripts/phase3/guard.php"; phase3AssertTestDatabase(); exit(Illuminate\Support\Facades\Artisan::call("migrate:fresh",["--force"=>true]));'; then
            echo 'Test database reset failed; inspect before rerunning.' >&2
            status=1
        fi
    fi
    if [ "$status" = 0 ]; then echo "===== PHASE 3 AUTOMATED VALIDATION COMPLETE ====="; fi
    exit "$status"
}
trap cleanup EXIT
# Generate a PG version of the actual PHPUnit configuration without touching .env or phpunit.xml.
sed -e 's/name="DB_CONNECTION" value="sqlite"/name="DB_CONNECTION" value="pgsql"/' \
    -e 's/name="DB_DATABASE" value=":memory:"/name="DB_DATABASE" value="pmwaypoint_phase12_test"/' \
    -e "s|name=\"APP_CONFIG_CACHE\" value=\"bootstrap/cache/config-testing.php\"|name=\"APP_CONFIG_CACHE\" value=\"$APP_CONFIG_CACHE\"|" \
    -e 's/name="CACHE_STORE" value="array"/name="CACHE_STORE" value="array" force="true"/' phpunit.xml > "$CONFIG"
echo '===== PREFLIGHT (LOCAL TEST DATABASE + REDIS) ====='
php -r 'require "scripts/phase3/bootstrap.php"; foreach (["users","posts","community_events"] as $table) { if (Illuminate\Support\Facades\Schema::hasTable($table) && Illuminate\Support\Facades\DB::table($table)->exists()) throw new RuntimeException("Test database contains existing records; refusing to reset."); } $c=Illuminate\Support\Facades\Cache::store("homepage"); $k="phase3-preflight"; if (!$c->put($k,"ok",10) || $c->get($k)!=="ok") throw new RuntimeException("Redis unavailable"); $c->forget($k); echo "PASS: guarded local PostgreSQL and Redis\n";'
GUARDED=1
BASE_PREFIX=$CACHE_PREFIX
echo '===== POSTGRESQL REGRESSION ====='
for test in Navigation/HomepageOptimizationTest Admin/HomepageSectionControlTest Admin/PageVisibilityTest Navigation/HomeNavigationTest Learning/CourseDynamicManagementTest Community/EngagementImplementationTest Community/CommunityReportWorkflowTest Members/MemberProfileAccessTest; do
    php vendor/bin/phpunit --configuration "$CONFIG" "tests/Feature/$test.php"
done
export CACHE_PREFIX="${BASE_PREFIX}_security"
echo '===== PHASE 3 SECURITY + CACHE TEST (REAL REDIS) ====='
php vendor/bin/phpunit --configuration "$CONFIG" tests/Feature/Navigation/HomepageCacheTest.php
export CACHE_PREFIX="${BASE_PREFIX}_benchmark"
echo '===== PHASE 3 POPULATED BENCHMARK ====='
PHASE3_POPULATED=1 php vendor/bin/phpunit --configuration "$CONFIG" tests/Feature/Navigation/HomepageCacheBenchmarkTest.php
export CACHE_PREFIX="${BASE_PREFIX}_burst"
echo '===== REAL REDIS SINGLE-FLIGHT BURST ====='
php scripts/phase3/burst.php
echo '===== SQLITE COMPATIBILITY ====='
PHASE3_TEST_REDIS=0 CACHE_STORE=array php vendor/bin/phpunit --configuration phpunit.xml tests/Feature/Navigation/HomepageCacheTest.php
echo '===== FRONTEND REGRESSION ====='
node --experimental-strip-types --test tests/Regression/pageVisibility.test.mjs tests/Regression/publicHomepageV2.test.mjs tests/Regression/memberProfileAccess.test.mjs tests/Regression/profilePrivacyPrototype.test.mjs tests/Regression/publicHomeCardParity.test.mjs tests/Regression/publicFullWidthHomepage.test.mjs tests/Regression/homepageFullControl.test.mjs tests/Regression/memberHomeNavigation.test.mjs
echo '===== TYPESCRIPT ====='
npm run types:check
echo '===== BUILD ====='
npm run build
