<?php

return [
    // Enable only after the additive migration and staging verification.
    'enabled' => (bool) env('PMC_HOMEPAGE_CACHE_ENABLED', false),
    // Keep the authoritative visibility check active independently during rollback.
    'live_visibility' => (bool) env('PMC_HOMEPAGE_LIVE_VISIBILITY', false),
    'ttl' => ['configuration' => 300, 'courses' => 180, 'posts' => 25, 'identity' => 180, 'events' => 60],
    'lease_seconds' => (int) env('PMC_HOMEPAGE_CACHE_LEASE_SECONDS', 30),
    'wait_ms' => (int) env('PMC_HOMEPAGE_CACHE_WAIT_MS', 100),
    'metrics' => (bool) env('PMC_HOMEPAGE_CACHE_METRICS', false),
];
