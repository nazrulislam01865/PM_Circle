import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('only the report hero is fixed at 400px and uses non-cropping contain', () => {
    const css = read('resources/css/pm-trends-detail.css');
    assert.match(css, /\.pm-public-trends-detail \.pm-report-reading > \.pm-report-photo\s*\{[^}]*height: 400px;[^}]*object-fit: contain;[^}]*object-position: center;/);
    assert.match(read('resources/css/pm-trends-public.css'), /\.pm-public-trends-image img\s*\{[^}]*object-fit: cover/);
});
test('image job uses report context and records visual direction using existing diagnostics', () => {
    const job = read('app/Domain/DailyChallenge/Jobs/GenerateDailyChallengeCover.php');
    const prompt = read('app/Domain/Careers/Services/CareerTrendCoverPrompt.php');
    assert.match(job, /if \(\$trend\) \{\s*\$coverPrompt = CareerTrendCoverPrompt::build/);
    assert.match(job, /\$data\['body_markdown'\] = \$article->body_markdown;/);
    assert.match(job, /'visual_direction' => \$coverDirection/);
    assert.match(job, /EditorialImageConnection::request\(\$model, \$prompt, \$size\)/);
    assert.match(prompt, /->limit\(5\)->get/);
    assert.match(prompt, /array_diff\(array_keys\(self::DIRECTIONS\), \$used\)/);
    assert.match(job, /DailyChallengeCoverPrompt::build/);
    const daily = read('app/Domain/DailyChallenge/Services/DailyChallengeCoverPrompt.php');
    assert.match(daily, /fictional project-management learning scenario/);
    assert.match(daily, /'decision_question' => self::referenceExcerpt\(\$scenario\['learner_prompt'\]/);
    assert.match(daily, /array_diff\(array_keys\(self::DIRECTIONS\)/);
});
test('advanced panel removed while saved connection and image settings remain', () => {
    const page = read('resources/js/pages/admin/CareerTrendSettings.tsx');
    assert.doesNotMatch(page, /Advanced AI integration & fallback|career-trends-provider-family|Manage fallback routing|providerChanged/);
    assert.match(page, /<ConnectionPanel[^>]*trendProvider=\{settings.ai_provider\}/);
    assert.match(page, /<EditorialImageConnectionPicker sharedWith="Daily Challenge"/);
    assert.match(page, /<EditorialCoverSettings compact id="trend"/);
    assert.match(page, /useForm<Settings>\(settings\)/);
});
