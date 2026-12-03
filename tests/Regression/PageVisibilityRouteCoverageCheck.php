<?php
require __DIR__.'/../../app/Support/Admin/PageVisibility.php';
use App\Support\Admin\PageVisibility as V;

$rules = V::disabled(array_fill_keys(array_keys(V::PAGES), ['enabled' => false]));
$protected = array_merge(V::PROTECTED, V::UNAVAILABLE);
$covered = static function (string $path) use ($rules, $protected): bool {
    if (V::blocked($rules, $path)) return true;
    foreach ($protected as [, , $patterns]) {
        foreach ($patterns as $pattern) if (V::matches($pattern, $path)) return true;
    }
    return false;
};
// Actual GET page routes declared outside the admin prefix and the API route groups.
$source = file_get_contents(__DIR__.'/../../routes/web.php');
$source = substr($source, strpos($source, "Route::get('/', [HomeController"));
$source = substr($source, 0, strpos($source, "Route::post('/posts',"));
preg_match_all("~Route::(?:get|inertia|redirect)\\('([^']+)'~", $source, $matches);
$nonPages = [
    '/community/feed-page', '/learning/editor-media/{course}/{scope}/{filename}', '/profile-media/{kind}/{filename}', '/post-media/{filename}',
    '/posts/{post}/check-media/{filename}', '/posts/{post}/media/{filename}', '/posts/check-feed', '/posts/{post}/reactions/users',
    '/posts/{post}/comments/preview', '/posts/{post}/comments/{comment}/check-status', '/posts/{post}/comments/{comment}/replies',
    '/posts/{post}/comments/{comment}/media/{filename}', '/events/host/{event}/registrants/download', '/feed',
    '/interview-preparation/sessions/{session}/answers/{position}', '/exams/pmp/ai-usage', '/exams/pmp/history', '/exams/pmp/start-options',
    '/exams/pmp/attempts/{attempt}/questions/{question}/ai-chat', '/learning/courses/{course}/lessons/{lesson}/image', '/activity-log/entries',
    '/help-center/requests/{ticket}/screenshot',
];
$paths = array_diff($matches[1], $nonPages, ['/dashboard/features/{feature}']);
foreach (['resume','interview','pmp','scrum','saved','public-profile','notifications','achievements','insights','simulations','career'] as $feature) $paths[] = '/dashboard/features/'.$feature;
$paths = array_merge($paths, ['/settings','/settings/account','/settings/profile','/settings/account/payments','/settings/security','/settings/appearance','/billing/orders/123','/billing/ai-orders/123']);
foreach ($paths as $route) {
    $sample = preg_replace('/\\{[^}]+\\}/', '123', $route);
    if (! $covered($sample)) throw new RuntimeException('Uncategorized route: '.$route);
}
echo count($paths)." routed page examples categorized\n";
