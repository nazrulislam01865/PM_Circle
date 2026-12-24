<?php

// PMwaypoint's browser is same-origin by default. Add only explicitly trusted web origins.
// Cookies are never enabled for cross-origin reads by this configuration.
return [
    'paths' => ['api/*', 'home/api/*', 'sanctum/csrf-cookie', 'home/sanctum/csrf-cookie'],
    'allowed_methods' => ['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'],
    'allowed_origins' => array_values(array_filter(array_map('trim', explode(',', (string) env('CORS_ALLOWED_ORIGINS', ''))),
        static fn (string $origin): bool => (bool) preg_match('~^https?://[a-z0-9.-]+(?::[0-9]{1,5})?$~iD', $origin))),
    'allowed_origins_patterns' => [],
    'allowed_headers' => ['Content-Type', 'Accept', 'Authorization', 'X-Requested-With', 'X-CSRF-TOKEN', 'X-XSRF-TOKEN'],
    'exposed_headers' => [],
    'max_age' => 0,
    'supports_credentials' => false,
];
