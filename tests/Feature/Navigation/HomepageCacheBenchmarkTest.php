<?php

namespace Tests\Feature\Navigation;

use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

final class HomepageCacheBenchmarkTest extends TestCase
{
    public function test_populated_homepage_warm_query_budget(): void
    {
        if (getenv('PHASE3_POPULATED') !== '1') {
            $this->markTestSkipped('Run scripts/phase3/validate.sh for the PostgreSQL/Redis benchmark.');
        }
        require_once base_path('scripts/phase3/guard.php');
        phase3AssertTestDatabase();
        $this->assertSame('pgsql', DB::connection()->getDriverName());
        $this->artisan('migrate:fresh')->assertExitCode(0);
        $this->withoutVite();
        config(['cache.default' => 'redis', 'inertia.ssr.enabled' => false,
            'pmwaypoint.demo_content_enabled' => false, 'community.engagement_stats_reads' => false,
            'community.engagement_stats_writes' => false, 'community.engagement_type_reads' => false,
            'community.engagement_write_gate' => false]);
        require base_path('scripts/phase3/seed.php');
        $tables = ['users', 'profiles', 'posts', 'post_reactions', 'comments', 'learning_courses', 'learning_demo_course_enrollments', 'learning_course_reviews', 'learning_course_recommendations', 'community_events'];
        foreach ($tables as $table) {
            DB::statement('ANALYZE '.$table);
            printf("\nDATASET %s=%d", $table, DB::table($table)->count());
        }
        echo "\n";
        $this->freezeTime();
        foreach ([false, true] as $enabled) {
            config(['homepage-cache.enabled' => $enabled, 'homepage-cache.metrics' => $enabled]);
            $cold = $this->measure();
            $this->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->has('courses', 8)->has('posts', 8)->has('members', 2)->has('events', 4));
            $samples = [];
            for ($i = 0; $i < 30; $i++) {
                $samples[] = $this->measure();
            }
            $counts = array_column($samples, 'queries');
            $times = array_column($samples, 'request_ms');
            $sql = array_column($samples, 'sql_ms');
            sort($times); sort($sql);
            $hits = 0; $eligible = 0;
            foreach ($samples as $sample) {
                $countsByOutcome = $sample['cache'];
                $hits += ($countsByOutcome['hit'] ?? 0) + ($countsByOutcome['wait_hit'] ?? 0) + ($countsByOutcome['hit_after_lock'] ?? 0);
                $eligible += array_sum($countsByOutcome);
            }
            $summary = ['phase' => $enabled ? 'phase3' : 'phase2', 'cold' => $cold, 'warm_runs' => count($samples),
                'warm_queries_min' => min($counts), 'warm_queries_max' => max($counts),
                'warm_request_p50_ms' => $times[14], 'warm_request_p95_ms' => $times[28], 'warm_request_p99_ms' => $times[29],
                'warm_sql_p50_ms' => $sql[14], 'observed_cache_hit_rate' => $eligible ? round($hits / $eligible * 100, 2) : null];
            echo 'BENCHMARK '.json_encode($summary, JSON_THROW_ON_ERROR).PHP_EOL;
            if ($enabled) {
                $this->assertLessThanOrEqual(2, max($counts), 'Warm homepage SQL budget');
                $this->assertGreaterThan(0, $eligible, 'Cache metrics must be recorded');
                $this->assertGreaterThanOrEqual(95, $summary['observed_cache_hit_rate']);
            }
        }
        $this->travelBack();
    }

    private function measure(): array
    {
        DB::enableQueryLog();
        DB::flushQueryLog();
        $start = hrtime(true);
        try {
            $response = $this->get('/');
            $ms = (hrtime(true) - $start) / 1000000;
            $response->assertOk();
            $queries = DB::getQueryLog();
            $response->assertInertia(fn (Assert $p) => $p->has('courses', 8)->has('posts', 8)->has('members', 2)->has('events', 4));
            return ['queries' => count($queries), 'sql_ms' => round(array_sum(array_column($queries, 'time')), 3), 'request_ms' => round($ms, 3), 'bytes' => strlen($response->getContent()), 'cache' => request()->attributes->get('homepage_cache_metrics', [])];
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
    }
}
