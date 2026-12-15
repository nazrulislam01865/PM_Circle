import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const domain = name => read(`app/Domain/Careers/Services/${name}.php`);
const service = read('app/Domain/AI/Services/AiEditorialService.php');
const provider = read('app/Domain/AI/Providers/OpenAiTrendResearchProvider.php');
const template = domain('CareerTrendArticleTemplate');
const scheduler = read('app/Console/Commands/PrepareCareerTrends.php');
test('new admissions reserve a pinned topic and reading depth in both paths', () => {
    const queue = domain('CareerTrendResearchQueue');
    const manual = read('app/Http/Controllers/Admin/AI/AiEditorialController.php');
    assert.match(queue, /get\(lock: true\)[\s\S]*CareerTrendTopicRotation::class\)->reserve/);
    assert.match(manual, /get\(lock: true\)[\s\S]*CareerTrendTopicRotation::class\)->reserve[\s\S]*manualSettings: \$settings/);
    assert.match(service, /\$researchSettings \?\? \$manualSettings/);
    assert.match(service, /\$researchSettings !== null \? \['verified','research'\] : \['verified'\]/);
});
test('research and writer use the saved editorial instructions and exclusions', () => {
    assert.match(provider, /'editorial_instruction'=>\$settings\['template_body'\]/);
    assert.match(provider, /'article_length'=>\$settings\['article_length'\]/);
    assert.match(template, /matchingKeywords\(\$excluded, \$content\), 'excluded_topics'/);
    assert.match(domain('CareerTrendGeneration'), /'excluded_topics' =>/);
    assert.match(template, /Prioritize report_settings.preferred_tags/);
});
test('cover uses pinned style, current connection dimensions, and no fixed publication ratio', () => {
    const job = read('app/Domain/DailyChallenge/Jobs/GenerateDailyChallengeCover.php');
    assert.match(template, /'coverStyle' => \(string\) \(\$settings\['cover_prompt'\]/);
    assert.match(job, /\$data\['article_meta'\]\['coverStyle'\] \?\? \$rules\['cover_prompt'\]/);
    assert.match(job, /EditorialImageConnection::validImage\(\$bytes, \$size\)/);
    assert.match(service, /EditorialImageConnection::actualSize\(\$bytes\) === null/);
    assert.doesNotMatch(service, /\$dimensions\[0\] \* 10 === \$dimensions\[1\] \* 16/);
    assert.match(service, /'coverStyle' => true/);
});
test('automatic release waits for ready cover, while explicit manual override stays available', () => {
    assert.match(scheduler, /whereIn\('d.cover_status', \['ready','skipped'\]\)/);
    assert.match(service, /\$draft->cover_status !== 'ready' \|\| ! \$draft->cover_image_path\)\) return null/);
    assert.match(service, /\$releaseTrendNow && isset\(\$data\['article_meta'\]\) && in_array\(\$draft->cover_status, \['failed', 'unknown'\], true\)/);
});
