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
    assert.match(command,/where\('rights_status', 'verified'\)/);
    assert.match(command,/whereBetween\('published_at'/);
    assert.match(command,/limit\(8\)/);
    assert.match(command,/slot_key', \$slot\)->exists/);
    assert.match(command,/where\('status', 'approved'\)/);
    assert.match(command,/where\('publication_at', '<=', now\(\)\)/);
    assert.match(read('routes/console.php'),/ai:prepare-trends'\)->everyFifteenMinutes\(\)->withoutOverlapping/);
});
test('both features persist keyword instructions and preserve the structured AI gateway', () => {
    const settings=read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php');
    assert.match(settings,/'keywords' => \['sometimes', 'nullable', 'string', 'max:1000'\]/);
    assert.match(settings,/'template_body'/);
    const brief=read('app/Domain/DailyChallenge/Services/DailyChallengeGenerationBrief.php');
    assert.match(brief,/if \(\$workspaceActive && ! \$keywords\)/);
    assert.match(brief,/'primary_topic' => \$keywords \? null/);
    assert.match(brief,/'keywords' => \$keywords/);
    assert.match(read('app/Domain/AI/Services/AiGateway.php'),/persistent editorial focus/);
    assert.match(read('app/Domain/AI/Services/AiExecutionService.php'),/array_diff\(\$urls, \$allowed\)/);
    assert.match(read('app/Domain/AI/Services/AiEditorialService.php'),/PUBLICATION_NOT_DUE/);
});
