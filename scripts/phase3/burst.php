<?php

use App\Support\Home\PublicHomepageCache;
use Illuminate\Http\Request;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\Cache;

$app = require __DIR__.'/bootstrap.php';
$cache = Cache::store('homepage');
if (($argv[1] ?? '') === 'worker') {
    $token = $argv[2] ?? '';
    if (! preg_match('/^[a-f0-9]{24}$/D', $token)) { exit(2); }
    $request = Request::create('/');
    $request->setRouteResolver(fn () => (new Route(['GET'], '/', fn () => null))->name('home'));
    $request->setUserResolver(fn () => null);
    $app->instance('request', $request);
    $cache->increment($token.':ready');
    $deadline = microtime(true) + 60;
    while (! $cache->get($token.':go')) {
        if (microtime(true) > $deadline) { exit(3); }
        usleep(10000);
    }
    $started = hrtime(true);
    $payload = PublicHomepageCache::preview('courses', [8, 'burst', $token], function () use ($cache, $token): array {
        $cache->increment($token.':builds');
        usleep(350000); // exceeds bounded waiter budget, but is well within lease
        return ['ok'];
    });
    echo json_encode(['payload' => $payload, 'ms' => round((hrtime(true)-$started)/1000000, 2)], JSON_THROW_ON_ERROR).PHP_EOL;
    exit(in_array($payload, [[], ['ok']], true) ? 0 : 4);
}
$workers = max(2, min(100, (int) (getenv('PHASE3_BURST_WORKERS') ?: 16)));
$token = bin2hex(random_bytes(12));
$cache->put($token.':ready', 0, 120);
$cache->put($token.':builds', 0, 120);
$processes = [];
$results = [];
try {
    for ($i = 0; $i < $workers; $i++) {
        $process = proc_open([PHP_BINARY, __FILE__, 'worker', $token], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, dirname(__DIR__, 2));
        if (! is_resource($process)) { throw new RuntimeException('Could not spawn burst worker.'); }
        fclose($pipes[0]);
        $processes[] = [$process, $pipes[1], $pipes[2]];
    }
    $deadline = microtime(true) + 45;
    while ((int) $cache->get($token.':ready') < $workers) {
        if (microtime(true) > $deadline) { throw new RuntimeException('Workers did not reach the barrier.'); }
        usleep(20000);
    }
    $cache->put($token.':go', true, 120);
    foreach ($processes as $i => [$process, $out, $err]) {
        $output = stream_get_contents($out);
        $error = stream_get_contents($err);
        fclose($out); fclose($err);
        $code = proc_close($process);
        unset($processes[$i]);
        if ($code !== 0) { throw new RuntimeException('Burst worker failed ('.$code.'): '.$error); }
        $results[] = json_decode(trim($output), true, 512, JSON_THROW_ON_ERROR);
    }
    $builders = (int) $cache->get($token.':builds');
    $hits = count(array_filter($results, fn ($r) => $r['payload'] === ['ok']));
    echo 'BURST '.json_encode(['workers' => $workers, 'builders' => $builders, 'payloads' => $hits, 'safe_empty' => $workers - $hits, 'max_ms' => max(array_column($results, 'ms'))], JSON_THROW_ON_ERROR).PHP_EOL;
    $samples = [];
    for ($i = 0; $i < 30; $i++) { $start = hrtime(true); $cache->get($token.':go'); $samples[] = (hrtime(true)-$start)/1000000; }
    sort($samples);
    echo 'REDIS '.json_encode(['samples'=>30,'read_p50_ms'=>round($samples[14],3),'read_p95_ms'=>round($samples[28],3)], JSON_THROW_ON_ERROR).PHP_EOL;
    if ($builders !== 1 || $hits < 1) { throw new RuntimeException('Single-flight assertion failed.'); }
} finally {
    foreach ($processes as [$process, $out, $err]) {
        proc_terminate($process); fclose($out); fclose($err); proc_close($process);
    }
    foreach (['ready', 'builds', 'go'] as $suffix) { $cache->forget($token.':'.$suffix); }
}
