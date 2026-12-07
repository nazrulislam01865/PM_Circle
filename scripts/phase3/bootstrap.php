<?php

require dirname(__DIR__, 2).'/vendor/autoload.php';
$app = require dirname(__DIR__, 2).'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
require_once __DIR__.'/guard.php';
phase3AssertTestDatabase();
if (Illuminate\Support\Facades\DB::connection()->getDriverName() !== 'pgsql'
    || config('cache.default') !== 'redis'
    || ! str_starts_with((string) config('cache.prefix'), 'pmwaypoint_phase3_test_')
    || config('queue.default') !== 'sync' || config('session.driver') !== 'array'
    || config('mail.default') !== 'array') {
    throw new RuntimeException('Incorrect isolated Phase 3 test configuration.');
}
$redis = config('database.redis.homepage_cache');
$host = empty($redis['url']) ? ($redis['host'] ?? null) : parse_url($redis['url'], PHP_URL_HOST);
if (! in_array($host, ['localhost', '127.0.0.1', '::1', '[::1]'], true)) {
    throw new RuntimeException('Refusing to test against non-local Redis.');
}
config(['homepage-cache.enabled' => true, 'homepage-cache.metrics' => false]);
return $app;
