<?php

use App\Support\Admin\SiteFooterContent;

require_once dirname(__DIR__, 2).'/app/Support/Admin/SiteFooterContent.php';

$root = dirname(__DIR__, 2);
$assert = static function (bool $condition, string $message): void {
    if (! $condition) {
        fwrite(STDERR, "FAIL: $message\n");
        exit(1);
    }
    echo "PASS: $message\n";
};
$legacy = (require $root.'/config/pmp-public.php')['footer'];
$defaults = SiteFooterContent::fromLegacy($legacy);
$expected = [
    'Company' => ['/contact'],
    'Learning' => ['/discover-pm', '/ai-resume-assistant', '/simulators/scrum'],
    'Community' => ['/members'],
];
$routes = file_get_contents($root.'/routes/web.php');
$old = $defaults;
foreach ($old['columns'] as &$column) {
    $paths = $expected[$column['title']] ?? [];
    foreach ($paths as $path) {
        $assert(in_array($path, array_column($column['links'], 'href'), true), "Default contains $path");
        $assert(preg_match("~^Route::(?:get|inertia)\\('".preg_quote($path, '~')."'~m", $routes) === 1, "Public route exists: $path");
    }
    $column['links'] = array_values(array_filter($column['links'], static fn (array $link): bool => ! in_array($link['href'], $paths, true)));
}
unset($column);
$assert(SiteFooterContent::addMissingPublicLinks($old) === $defaults, 'Existing standard footer gains exactly the new links');
$assert(SiteFooterContent::addMissingPublicLinks($defaults) === $defaults, 'Backfill is idempotent');
$custom = $old;
$custom['bottom_links'][] = ['label' => 'People', 'href' => '/members/'];
$custom['columns'][1]['links'][] = ['label' => 'Resume preview', 'href' => '/ai-resume-assistant'];
$custom['columns'][0]['visible'] = false;
$updated = SiteFooterContent::addMissingPublicLinks($custom);
$assert($updated['columns'][0] === $custom['columns'][0], 'Hidden column remains untouched');
$assert(! in_array('/members', array_column($updated['columns'][2]['links'], 'href'), true), 'Existing bottom link is not duplicated');
$assert(count(array_filter($updated['columns'][1]['links'], static fn (array $link): bool => $link['href'] === '/ai-resume-assistant')) === 1, 'Custom link label and destination are preserved');
$assert($updated['bottom_links'] === $custom['bottom_links'] && $updated['member_links'] === $custom['member_links'] && $updated['socials'] === $custom['socials'], 'Bottom, compact member and social links are unchanged');
$empty = $old;
$empty['columns'] = [];
$assert(SiteFooterContent::addMissingPublicLinks($empty) === $empty, 'Deliberately empty footer remains empty');
$full = $old;
$full['columns'][1]['links'] = array_fill(0, 16, ['label' => 'Existing', 'href' => '/learning']);
$assert(SiteFooterContent::addMissingPublicLinks($full)['columns'][1] === $full['columns'][1], 'Editor link capacity is respected');
$legacy['show_explore'] = false;
$legacy['show_support'] = false;
$disabled = SiteFooterContent::fromLegacy($legacy);
$assert(! in_array('Learning', array_column($disabled['columns'], 'title'), true) && ! in_array('Company', array_column($disabled['columns'], 'title'), true), 'Legacy visibility switches remain respected');

$removed = ['/simulators/project', '/simulators/business-analysis', '/simulators/capm', '/simulators/pmi-acp'];
$allDefaultLinks = array_merge(...array_column($defaults['columns'], 'links'));
$previous = $defaults;
foreach ($removed as $path) {
    $assert(! in_array($path, array_column($allDefaultLinks, 'href'), true), "Default omits $path");
    $assert(preg_match("~^Route::(?:get|inertia)\\('".preg_quote($path, '~')."'~m", $routes) === 1, "Existing simulator route preserved: $path");
    $previous['columns'][1]['links'][] = ['label' => 'Coming soon', 'href' => $path];
}
$previous['columns'][0]['links'][] = ['label' => 'Renamed', 'href' => '/simulators/project/#info'];
$previous['bottom_links'][] = ['label' => 'CAPM', 'href' => '/simulators/capm'];
$previous['member_links'][] = ['label' => 'ACP', 'href' => '/simulators/pmi-acp'];
$assert(SiteFooterContent::removeComingSoonLinks($previous) === $defaults, 'Cleanup removes only retired destinations from all navigation lists');
$assert(SiteFooterContent::removeComingSoonLinks($defaults) === $defaults, 'Cleanup is idempotent');
$assert(SiteFooterContent::addMissingPublicLinks($defaults) === $defaults, 'Backfill does not restore retired destinations');
