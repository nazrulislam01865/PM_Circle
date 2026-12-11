#!/usr/bin/env bash
# Local/staging verification only; no production deployment or provider credentials used here.
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ "${1:-}" != '--confirm-isolated-db' ]]; then
    echo 'Confirm PostgreSQL pmwaypoint_phase12_test on 127.0.0.1 is an isolated disposable test database.' >&2
    echo 'Run: bash scripts/ai/verify-phase56.sh --confirm-isolated-db' >&2
    exit 1
fi
if [[ ! -f vendor/autoload.php || ! -d node_modules ]]; then
    echo 'Install the project Composer and npm dependencies first.' >&2
    exit 1
fi
if [[ -f bootstrap/cache/config-phase12-pgsql.php || -f bootstrap/cache/routes-phase12-testing.php ]]; then
    echo 'Remove only the dedicated stale PHPUnit config/route cache files before testing.' >&2
    exit 1
fi
# The supplied PHPUnit configuration forces pgsql and pmwaypoint_phase12_test.
# Explicitly isolate host and URL; do not flush shared Redis or run production migrations.
export DB_HOST=127.0.0.1 DB_DATABASE=pmwaypoint_phase12_test DB_CONNECTION=pgsql DB_URL= CACHE_STORE=array QUEUE_CONNECTION=sync
for test in AiCentralPhase12PolicyCheck AiHttpPolicyCheck AiPhase34OptimizationCheck AiPhase56MetricsCheck ProviderSafetySmoke CareerTrendGenerationCheck CareerTrendEvidenceCheck CareerTrendArticleTemplateCheck DailyChallengeTemplateCheck SharedAssistantAllowanceCheck; do
    php "tests/Regression/$test.php"
done
vendor/bin/phpunit -c phpunit.phase12.xml --filter='AiPhase56|AiHttpCooldownTest|AiGatewayIntegrityTest|LessonAiAssistantTest|NanoCourseSafetyTest|AiUsageDashboardTest|CareerTrend|DailyChallenge|InterviewAiReviewTest|Resume|ProfileEditorPrototypeTest'
npm run types:check
npm run build:ssr
printf '\nTargeted automated checks passed. Live staging and actual worker verification remain required.\n'
