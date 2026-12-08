<?php

// No application dependencies required. Run with php tests/Regression/ErrorPagesCheck.php.
$root = dirname(__DIR__, 2);
$views = $root.'/resources/views/errors';
$build = require $views.'/data.php';
$catalog = require $views.'/catalog.php';
$expected = [403, 404, 405, 419, 429, 500, 502, 503, 504];
$check = static function (bool $condition, string $message): void {
    if (! $condition) {
        fwrite(STDERR, "FAIL: $message\n");
        exit(1);
    }
};
$check(array_keys($catalog) === $expected, 'All nine codes are catalogued');
foreach ($expected as $status) {
    $page = $build($status, null, '/return?tab=1', '/previous');
    $check($page['branding']['logo_url'] === '/images/branding/pmwaypoint.png', 'Project logo fallback');
    $check(count($page['actions']) === 2, 'Two recovery actions for '.$status);
    $check(is_file($root.'/public'.$page['illustration']), 'Illustration '.$status);
    $html = file_get_contents($root.'/public/errors/'.$status.'.html');
    $check(str_contains($html, 'data-pm-error-page="'.$status.'"'), 'Correct page '.$status);
    $check(str_contains($html, 'noindex, nofollow'), 'No indexing');
    $check(str_contains($html, '/errors/theme.css') && ! str_contains($html, '/build/assets/'), 'Standalone stylesheet');
    $check(is_file($views.'/'.$status.'.php'), 'Laravel status view '.$status);
}
foreach (['//attacker.test/path', '/\\attacker.test/path', 'https://attacker.test', "/\nunsafe"] as $url) {
    $page = $build(419, null, $url, $url);
    $check($page['actions'][0]['href'] === '/', 'Reject unsafe retry URL');
    $check($build(403, null, null, $url)['actions'][1]['href'] === '/', 'Reject unsafe back URL');
}
$check($build(419, null, '/safe?tab=1')['actions'][0]['href'] === '/safe?tab=1', 'Safe GET retry preserved');
$check($build(404)['actions'][1]['href'] === '/learning', 'Browse Courses points to existing route');
$check($build(419)['actions'][1]['href'] === '/login', 'Sign In points to existing route');
echo "PASS: nine shared error pages, artwork, recovery actions, and unsafe navigation rejection.\n";
