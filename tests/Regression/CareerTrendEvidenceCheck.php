<?php
// Dependency-free executable contract check for the pure research parser.
require __DIR__.'/../../app/Domain/Careers/Services/CareerTrendResearch.php';
require __DIR__.'/../../app/Domain/AI/Providers/OpenAiTrendResearchProvider.php';
use App\Domain\Careers\Services\CareerTrendResearch as Research;
use App\Domain\AI\Providers\OpenAiTrendResearchProvider as Provider;
$checks = 0;
function check(bool $ok, string $label): void {
    global $checks;
    if (!$ok) { fwrite(STDERR, "FAIL: $label\n"); exit(1); }
    ++$checks;
    echo "PASS: $label\n";
}
$a = ['url'=>'https://publisher.example/article?utm_source=tracking#part','title'=>'Evidence','description'=>'A source summary','page_age'=>'2026-12-08'];
check(Provider::decodeEvidence(json_encode(['sources'=>[$a]])) === [$a], 'JSON envelope');
check(Provider::decodeEvidence(json_encode([$a])) === [$a], 'Legacy JSON array');
check(Provider::decodeEvidence("```json\n".json_encode(['sources'=>[$a]])."\n```") === [$a], 'Fenced JSON');
check(Provider::decodeEvidence('not json') === null, 'Reject malformed payload');
check(Provider::decodeEvidence('{"sources":"not a list"}') === null, 'Reject invalid envelope');
check(Research::canonicalUrl($a['url']) === 'https://publisher.example/article', 'Safe tracking normalization');
check(Research::canonicalUrl('https://publisher.example/a?id=1&id=2') !== Research::canonicalUrl('https://publisher.example/a?id=2'), 'Preserve repeated significant query parameters');
check(Research::canonicalUrl('https://publisher.example/a?id=1') !== Research::canonicalUrl('https://publisher.example/a?id=2'), 'Keep distinct article URLs');
check(Research::canonicalUrl('http://publisher.example/a') === null, 'HTTPS only');
check(Research::canonicalUrl('https://publisher.example@evil.example/a') === null, 'Reject URL credentials');
$matched = Provider::matchEvidence([$a, ['url'=>'https://publisher.example/invented'], ['url'=>'https://publisher.example/article?id=2']], ['https://publisher.example/article']);
check(count($matched) === 1 && $matched[0]['url'] === 'https://publisher.example/article', 'Only returned URL identities accepted');
$items = [['publisher'=>'a','url'=>'1'],['publisher'=>'a','url'=>'2'],['publisher'=>'b','url'=>'3'],['publisher'=>'a','url'=>'4']];
check(array_column(Research::prioritize($items),'url') === ['1','3','2','4'], 'Diverse publishers prioritized without hidden caps');
check(count(Research::prioritize(array_slice($items,0,2))) === 2, 'One publisher does not invalidate distinct URLs');
$partial = '{"sources":['.json_encode($a).',{"url":"https://publisher.example/unfinished';
check(Provider::completeEvidenceRows($partial) === [$a], 'Recover only complete JSON rows from a truncated response');
check(Provider::completeEvidenceRows('{"sources":[{"url":"unfinished') === [], 'Reject an unfinished first row');
$quoted = array_replace($a,['description'=>'A string containing \"quotes\" and {braces}']);
check(Provider::completeEvidenceRows("```json\n[".json_encode($quoted).', {') === [$quoted], 'Handle escaped quotes and braces');
check(Provider::completeEvidenceRows('untrusted prose '.json_encode([$a])) === [], 'Reject unstructured prefix');
check(Provider::outputAllowance(1700,1,4096,8192) === 4096, 'Research has independent output allowance');
check(Provider::outputAllowance(1700,2,4096,8192) === 8192, 'Retry grows output allowance');
check(Provider::outputAllowance(1700,6,4096,8192) === 8192, 'Research retry cap');
check(Provider::outputAllowance(10000,1,4096,8192) === 10000, 'Preserve higher configured model allowance');
check(Provider::reservation(['input'=>1,'output'=>2],0.01,2,10000,4000) >= 0.038, 'Automatic reservation includes search and token costs');
echo "$checks checks passed\n";
