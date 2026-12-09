import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { publishingPreview } from '../../resources/js/components/admin/career-trends/schedule.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
test('daily preview supports short or multiple-day lead time', () => {
    const base = {frequency:'daily', timezone:'Asia/Dhaka', publish_day:'0', publish_time:'09:00', lead_hours:'12'};
    const result = publishingPreview(base,new Date('2026-12-03T03:00:00Z'));
    assert.equal(result.publicationDate,'2026-12-04');
    assert.equal(result.draft,'Thu, 3 Dec · 9:00 PM');
    const long = publishingPreview({...base,lead_hours:'72'},new Date('2026-12-03T03:00:00Z'));
    assert.equal(long.publicationDate,'2026-12-07');
});
test('scheduler is opt-in, uses verified dated sources and idempotent slots', () => {
    const command=read('app/Console/Commands/PrepareCareerTrends.php');
    assert.match(command,/! \$settings\['automation_enabled'\]/);
    const selector=read('app/Domain/Careers/Services/CareerTrendSourceSelector.php');
    assert.match(command,/\$selector->select\(\$settings\)/);
    assert.match(selector,/where\('rights_status', 'verified'\)/);
    assert.match(selector,/whereBetween\('published_at'/);
    assert.match(selector,/limit\(\$limit\)/);
    assert.match(selector,/limit\(24\)/);
    assert.match(selector,/array_slice\(\$ranked, 0, \$limit\)/);
    assert.match(command,/slot_key', \$slot\)->exists/);
    assert.match(command,/where\('status', 'approved'\)/);
    assert.match(command,/where\('publication_at', '<=', now\(\)\)/);
    assert.match(read('routes/console.php'),/ai:prepare-trends'\)->everyFifteenMinutes\(\)->withoutOverlapping/);
});
test('daily keywords rotate while career trend keywords remain persistent', () => {
    const settings=read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php');
    assert.match(settings,/'keywords' => \['sometimes', 'nullable', 'string', 'max:1000'\]/);
    assert.match(settings,/'template_body'/);
    const brief=read('app/Domain/DailyChallenge/Services/DailyChallengeGenerationBrief.php');
    assert.match(brief,/if \(\$workspaceActive\)/);
    assert.match(brief,/'primary_topic' => \$selectedTopic/);
    assert.match(brief,/'keywords' => \$selectedKeywords/);
    assert.match(brief,/'excluded_keywords' => \$excludedKeywords/);
    assert.match(read('app/Domain/AI/Services/AiGateway.php'),/persistent editorial focus/);
    assert.match(read('app/Domain/AI/Services/AiExecutionService.php'),/array_diff\(\$urls, \$allowed\)/);
    assert.match(read('app/Domain/AI/Services/AiEditorialService.php'),/PUBLICATION_NOT_DUE/);
});

test('career trend keyword mode overrides legacy topics and both generators receive history', () => {
    const editorial=read('app/Domain/AI/Services/AiEditorialService.php');
    const history=read('app/Domain/AI/Services/EditorialHistory.php');
    const gateway=read('app/Domain/AI/Services/AiGateway.php');
    assert.match(editorial,/if \(\$keywords\) \$settings\['topics'\] = \[\]/);
    assert.match(editorial,/'editorial_keywords' => \$keywords/);
    assert.match(editorial,/EditorialHistory::class\)->scenarios\(\)/);
    assert.match(editorial,/EditorialHistory::class\)->trends\(/);
    assert.match(read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php'),/EditorialHistory::class\)->scenarios\(\)/);
    assert.match(history,/'recent_content_to_avoid'/);
    assert.match(history,/'situation'/);
    assert.match(history,/limit\(4\)/);
    assert.match(gateway,/entire unchanged list/);
    assert.match(read('app/Domain/AI/Services/AiExecutionService.php'),/EditorialHistory::repeatsSummary/);
});
