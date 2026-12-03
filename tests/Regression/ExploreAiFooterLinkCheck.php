<?php

use App\Support\Admin\SiteFooterContent;

require_once dirname(__DIR__, 2).'/app/Support/Admin/SiteFooterContent.php';

$assert = static function (bool $condition, string $message): void {
    if (! $condition) {
        fwrite(STDERR, "FAIL: $message\n");
        exit(1);
    }
    echo "PASS: $message\n";
};
$defaults = SiteFooterContent::fromLegacy((require dirname(__DIR__, 2).'/config/pmp-public.php')['footer']);
$link = ['label' => 'Explore AI', 'href' => '/explore-ai'];
$assert(in_array($link, $defaults['columns'][1]['links'], true), 'Default Learning footer displays Explore AI');
$missing = $defaults;
$missing['columns'][1]['links'] = array_values(array_filter($missing['columns'][1]['links'], fn ($item) => $item !== $link));
$updated = SiteFooterContent::addExploreAiLink($missing);
$expected = $missing;
$expected['columns'][1]['links'][] = $link;
$assert($updated === $expected, 'Missing Explore AI is appended without changing any existing setting');
$assert(SiteFooterContent::addExploreAiLink($updated) === $updated, 'Migration repair is idempotent');
foreach (['/explore-ai', '/#pm-v2-ai'] as $oldHref) {
    $old = $missing;
    $old['columns'][1]['links'][] = ['label' => 'AI Tools', 'href' => $oldHref];
    $assert(SiteFooterContent::addExploreAiLink($old) === $expected, "Legacy AI Tools link is normalized: $oldHref");
}
$custom = $missing;
$custom['columns'][0]['links'][] = ['label' => 'Our AI services', 'href' => '/explore-ai/'];
$assert(SiteFooterContent::addExploreAiLink($custom) === $custom, 'Custom visible link is preserved without duplication');
$custom = $missing;
$custom['bottom_links'][] = $link;
$assert(SiteFooterContent::addExploreAiLink($custom) === $custom, 'Visible bottom link is not duplicated');
$custom = $missing;
$custom['columns'][1]['title'] = 'Study resources';
$renamed = SiteFooterContent::addExploreAiLink($custom);
$custom['columns'][1]['links'][] = $link;
$assert($renamed === $custom, 'Renamed Learning column is identified through its course link');
$hidden = $missing;
$hidden['columns'][1]['visible'] = false;
$assert(SiteFooterContent::addExploreAiLink($hidden) === $hidden, 'Hidden Learning column is preserved');
$full = $missing;
$full['columns'][1]['links'] = array_fill(0, 16, ['label' => 'Existing', 'href' => '/learning']);
$assert(SiteFooterContent::addExploreAiLink($full) === $full, 'Existing 16-link limit is respected');
$empty = $missing;
$empty['columns'] = [];
$assert(SiteFooterContent::addExploreAiLink($empty) === $empty, 'Deliberately empty footer is not overwritten');
$assert(! in_array('/simulators/project', array_column($updated['columns'][1]['links'], 'href'), true), 'Previously removed coming-soon links remain removed');
