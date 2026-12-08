<?php

// Framework-independent data builder: also used when generating static outage pages.
return static function (int $status, ?array $branding = null, ?string $retryUrl = null, ?string $backUrl = null): array {
    $catalog = require __DIR__.'/catalog.php';
    $page = $catalog[$status];
    $defaultBranding = ['name' => 'PMwaypoint', 'logo_url' => '/images/branding/pmwaypoint.png', 'custom_logo' => false];
    $branding = $branding ?? $defaultBranding;
    // Only same-origin relative paths can be rendered as navigation destinations.
    $local = static fn (?string $url): bool => is_string($url) && str_starts_with($url, '/') && ! str_starts_with($url, '//') && ! preg_match('/[\\\\\x00-\x20\x7f]/', $url);
    $retryUrl = $local($retryUrl) ? $retryUrl : null;
    $backUrl = $local($backUrl) ? $backUrl : '/';
    $actions = [
        'home' => ['label' => 'Go to Home', 'icon' => 'home', 'href' => '/'],
        'back' => ['label' => 'Go Back', 'icon' => 'back', 'href' => $backUrl],
        'courses' => ['label' => 'Browse Courses', 'icon' => null, 'href' => '/learning'],
        'signin' => ['label' => 'Sign In', 'icon' => 'user', 'href' => '/login'],
        'refresh' => ['label' => 'Refresh Page', 'icon' => 'refresh', 'href' => $retryUrl ?? '/'],
        'retry' => ['label' => 'Try Again', 'icon' => 'refresh', 'href' => $retryUrl ?? '/'],
        'check' => ['label' => 'Check Again', 'icon' => 'refresh', 'href' => $retryUrl ?? '/'],
        'later' => ['label' => 'Try Again Later', 'icon' => 'clock', 'href' => $retryUrl ?? '/'],
    ];
    // The 403 secondary button is text-only in the approved reference.
    if ($status === 403) {
        $actions['back']['icon'] = null;
    }
    return [
        'status' => $status, 'title' => $page['title'], 'description' => $page['description'],
        'branding' => $branding, 'defaultBranding' => $defaultBranding,
        'illustration' => '/errors/illustrations/'.$status.'.webp',
        'actions' => array_map(static fn (string $key): array => ['key' => $key] + $actions[$key], $page['actions']),
    ];
};
