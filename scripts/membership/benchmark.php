<?php

// Read-only comparison against a populated, isolated local PostgreSQL test DB.
// Reuse the project's existing database guard; never benchmark production here.
use App\Domain\Billing\Actions\SetTemporaryMembership;
use App\Domain\Billing\Queries\CurrentMemberPlan;
use App\Models\User;
use Illuminate\Support\Facades\DB;

require dirname(__DIR__, 2).'/vendor/autoload.php';
$app = require dirname(__DIR__, 2).'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
require_once dirname(__DIR__).'/phase3/guard.php';
phase3AssertTestDatabase();
if (DB::connection()->getDriverName() !== 'pgsql') {
    throw new RuntimeException('Use the existing isolated PostgreSQL test database.');
}

$limit = filter_var($argv[1] ?? 100, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 1000]]);
if ($limit === false) throw new InvalidArgumentException('Sample size must be 1-1000.');
$members = User::query()->where('is_admin', false)->orderBy('id')->limit($limit)->get(['id']);
if ($members->isEmpty()) throw new RuntimeException('Seed representative synthetic members in the isolated test DB first. No records were written.');
$resolver = app(CurrentMemberPlan::class);
$totals = [];
$examples = [];

// Original two-query resolver semantics. Both paths are measured on the same DB.
$previous = static function (User $member): array {
    $now = now('UTC');
    $term = CurrentMemberPlan::activePaidTerms($now)->where('subscriptions.user_id', $member->id)
        ->orderByDesc('subscriptions.ends_at')->orderByDesc('subscriptions.id')
        ->first(['plans.code', 'subscriptions.starts_at', 'subscriptions.ends_at', 'subscriptions.status', 'subscriptions.cancel_at_term_end', 'plan_prices.months']);
    if ($term) return ['code' => $term->code, 'source' => 'subscription', 'status' => $term->cancel_at_term_end ? 'cancel_at_term_end' : $term->status,
        'months' => (int) $term->months, 'starts_at' => $term->starts_at, 'ends_at' => $term->ends_at];
    if (SetTemporaryMembership::honoursExistingGrants()) {
        $term = CurrentMemberPlan::activeComplimentaryGrants($now)->where('user_id', $member->id)->first(['plan_code', 'months', 'starts_at', 'ends_at']);
        if ($term) return ['code' => $term->plan_code, 'source' => 'complimentary', 'status' => 'complimentary',
            'months' => $term->months === null ? null : (int) $term->months, 'starts_at' => $term->starts_at, 'ends_at' => $term->ends_at];
    }
    return ['code' => 'free', 'source' => 'none', 'status' => 'free', 'months' => null, 'starts_at' => null, 'ends_at' => null];
};

DB::enableQueryLog();
try {
    foreach ($members as $member) {
        DB::flushQueryLog();
        $start = hrtime(true);
        $old = $previous($member);
        $oldMs = (hrtime(true) - $start) / 1e6;
        $oldQueries = count(DB::getQueryLog());
        DB::flushQueryLog();
        $start = hrtime(true);
        $new = $resolver->fresh($member);
        $newMs = (hrtime(true) - $start) / 1e6;
        $queries = DB::getQueryLog();
        if ($old !== $new) throw new RuntimeException('Resolver parity failed. Check concurrent edits or term boundaries in the isolated fixture.');
        $source = $new['source'];
        $totals[$source]['members'] = ($totals[$source]['members'] ?? 0) + 1;
        $totals[$source]['before_queries'] = ($totals[$source]['before_queries'] ?? 0) + $oldQueries;
        $totals[$source]['after_queries'] = ($totals[$source]['after_queries'] ?? 0) + count($queries);
        $totals[$source]['before_ms'][] = $oldMs;
        $totals[$source]['after_ms'][] = $newMs;
        $examples[$source] ??= $queries[0];
    }
} finally {
    DB::disableQueryLog();
    DB::flushQueryLog();
}
foreach ($totals as &$group) {
    foreach (['before_ms', 'after_ms'] as $key) {
        $times = $group[$key];
        sort($times);
        $group[$key] = ['p50' => round($times[(int) ceil(count($times) * .5) - 1], 3),
            'p95' => round($times[(int) ceil(count($times) * .95) - 1], 3)];
    }
}
unset($group);
echo json_encode(['resolver_only' => $totals, 'parity' => true, 'note' => 'Sequential CLI sample, not HTTP or concurrent capacity. Timing affected by warm cache.'], JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR).PHP_EOL;
// Show plan nodes/index names only; omit SQL, row IDs and any private values.
foreach ($examples as $source => $query) {
    $rows = DB::select('EXPLAIN (FORMAT JSON) '.$query['query'], $query['bindings'], false);
    $plan = json_decode((string) array_values((array) $rows[0])[0], true, 512, JSON_THROW_ON_ERROR)[0]['Plan'];
    $nodes = [];
    $walk = static function (array $node) use (&$walk, &$nodes): void {
        $nodes[] = $node['Node Type'].(isset($node['Index Name']) ? ' / '.$node['Index Name'] : '');
        foreach ($node['Plans'] ?? [] as $child) $walk($child);
    };
    $walk($plan);
    echo $source.': '.implode(' -> ', $nodes).PHP_EOL;
}
