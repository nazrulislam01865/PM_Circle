<?php
require __DIR__.'/../../app/Support/Admin/PageVisibility.php';
use App\Support\Admin\PageVisibility as V;
$count = 0;
function check(bool $condition, string $message): void {
    global $count;
    if (! $condition) { throw new RuntimeException($message); }
    ++$count;
}
check(V::disabled([]) === [], 'default visible');
check(V::disabled(['unknown' => ['enabled' => false]]) === [], 'unknown page ignored');
foreach (V::PAGES as $key => [, , $paths]) {
    $rules = V::disabled([$key => ['enabled' => false, 'reason' => 'Not ready']]);
    check(count($rules) === 1 && $rules[0]['reason'] === 'Not ready', $key);
    foreach ($paths as $pattern) {
        [$path, $query] = array_pad(explode('?', $pattern, 2), 2, '');
        parse_str($query, $params);
        $base = str_ends_with($path, '/*') ? substr($path, 0, -2) : $path;
        $base = strtr($base, ['{id}' => '123', '{segment}' => 'example', '{event}' => 'example-event', '{path}' => 'example-path']);
        check(V::blocked($rules, $base, $params)['key'] === $key, $pattern);
        if ($base !== '/') check(V::blocked($rules, $base.'/', $params) !== null, 'trailing slash '.$pattern);
        if (str_ends_with($path, '/*')) check(V::blocked($rules, $base.'/example/123') !== null, 'child '.$pattern);
        if ($query) check(V::blocked($rules, $base) === null || in_array($base, $paths), 'query only '.$pattern);
    }
    check(V::disabled([$key => ['enabled' => true]]) === [], 'reenable '.$key);
}
$all = V::disabled(array_fill_keys(array_keys(V::PAGES), ['enabled' => false]));
foreach (['/admin/page-visibility','/login','/register','/forgot-password','/settings/account','/settings/profile','/membership','/terms','/privacy','/refund-policy','/webhooks/payments/example','/up'] as $protected) check(V::blocked($all, $protected) === null, 'protected '.$protected);
check(V::blocked(V::disabled(['explore-ai'=>['enabled'=>false]]), '/explore-ai-other') === null, 'exact path');
check(V::disabled(['explore-ai'=>['enabled'=>false,'reason'=>'']])[0]['reason'] === V::DEFAULT_REASON, 'default reason');
foreach (V::PROTECTED as $key => [, , $paths]) {
    check(! isset(V::PAGES[$key]), 'protected key '.$key);
    foreach ($paths as $pattern) {
        [$path, $query] = array_pad(explode('?', $pattern, 2), 2, '');
        parse_str($query, $params);
        $path = strtr($path, ['{id}' => '123', '{segment}' => 'example']);
        check(V::blocked($all, $path, $params) === null, 'protected route '.$pattern);
    }
}
foreach (V::PARENTS as $child => $parent) {
    $rules = V::disabled([$parent => ['enabled' => false]]);
    foreach (V::PAGES[$child][2] as $pattern) {
        [$path, $query] = array_pad(explode('?', $pattern, 2), 2, '');
        parse_str($query, $params);
        $path = strtr(rtrim($path, '*'), ['{id}' => '123', '{segment}' => 'example', '{event}' => 'example-event', '{path}' => 'example-path']);
        check(V::blocked($rules, $path, $params) !== null, 'parent '.$parent.' covers '.$pattern);
    }
}
check(V::blocked(V::disabled(['event-details'=>['enabled'=>false]]), '/events/create') === null, 'event create separate');
check(V::blocked(V::disabled(['learning-path-details'=>['enabled'=>false]]), '/learning/my-learning') === null, 'learning path does not match reserved routes');
check(V::blocked(V::disabled(['course-lesson'=>['enabled'=>false]]), '/learning/courses/scrum/lessons/2') !== null, 'lesson block');
check(V::blocked(V::disabled(['course-lesson'=>['enabled'=>false]]), '/learning/courses/scrum') === null, 'course details independent');
check(V::blocked(V::disabled(['pmp-result'=>['enabled'=>false]]), '/exams/pmp/attempts/123/review') === null, 'exam review independent');
echo "$count page visibility assertions passed\n";
