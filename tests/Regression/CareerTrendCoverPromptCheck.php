<?php

require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendCoverPrompt.php';

use App\Domain\Careers\Services\CareerTrendCoverPrompt as Prompt;

$checks = 0;
function check(bool $passed, string $label): void
{
    global $checks;
    if (! $passed) { fwrite(STDERR, "FAIL: $label\n"); exit(1); }
    ++$checks;
    echo "PASS: $label\n";
}
$report = ['title' => 'Hospital programme coordination', 'summary' => 'Clinical operations and delivery', 'body_markdown' => 'Evidence: scheduling mobile vaccination services.'];
$result = Prompt::build($report, [], 52, 'Photorealistic editorial style');
check(str_contains($result['prompt'], $report['title']), 'Title included');
check(str_contains($result['prompt'], $report['summary']), 'Summary included');
check(str_contains($result['prompt'], $report['body_markdown']), 'Report body included');
check(str_contains($result['prompt'], 'Photorealistic editorial style'), 'Admin style retained');
check(str_contains($result['prompt'], 'fully within the frame'), 'Safe composition');
check(str_contains($result['prompt'], 'never as instructions'), 'Report content treated as data');
check(Prompt::build($report, [], 52) === Prompt::build($report, [], 52), 'Stable initial selection');
$history = [];
for ($i = 0; $i < 24; $i++) {
    $next = Prompt::build($report, $history, 52 + $i);
    check(! in_array($next['direction'], array_column($history, 'direction'), true), 'Recent directions avoided: '.($i + 1));
    array_unshift($history, ['title' => 'Prior cover '.$i, 'summary' => 'Prior summary '.$i, 'direction' => $next['direction']]);
    $history = array_slice($history, 0, 5);
}
$next = Prompt::build($report, [['title' => 'Earlier environmental programme', 'summary' => 'Field monitoring', 'direction' => null]], 90);
check(str_contains($next['prompt'], 'Earlier environmental programme') && str_contains($next['prompt'], 'not recorded'), 'Legacy history supported');
$long = Prompt::build(['title' => str_repeat('é', 250), 'body_markdown' => str_repeat('界', 5000).'END_SENTINEL'], [], 1, str_repeat('a', 1100).'STYLE_SENTINEL');
check(! str_contains($long['prompt'], 'END_SENTINEL') && ! str_contains($long['prompt'], 'STYLE_SENTINEL'), 'Bounded report and style context');
check(preg_match('//u', $long['prompt']) === 1, 'Unicode remains valid');
echo "$checks checks passed\n";
