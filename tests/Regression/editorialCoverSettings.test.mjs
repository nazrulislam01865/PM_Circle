import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('creatable controls keep the input outside the wrapping tag list and suggestions in flow', () => {
    const component = read('resources/js/components/admin/AdminCreatableMultiChoice.tsx');
    assert.match(component, /<\/button><\/span>\)\}<\/div>\}\s*<div className="pm-admin-multi-inline-control pm-admin-creatable-control">\s*<input/);
    const css = read('resources/css/pm-career-trend-settings.css');
    assert.match(css, /pm-admin-creatable-control input:not\(\[type=checkbox\]\).*width: 100%/);
    assert.match(css, /pm-admin-creatable-options \{ position: relative/);
});
test('both editorial settings persist opt-in and bounded prompt with shared controls', () => {
    assert.match(read('app/Domain/Careers/Services/CareerTrendSettings.php'), /'cover_enabled' => false/);
    assert.match(read('app/Domain/DailyChallenge/Services/WorkspaceRules.php'), /'cover_enabled' => \(bool\) config\('pm-ai.daily_cover_enabled'\)/);
    assert.match(read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php'), /'cover_prompt' => \['sometimes', 'nullable', 'string', 'max:1000'\]/);
    assert.match(read('app/Http/Controllers/Admin/DailyChallenge/WorkspaceController.php'), /'cover_prompt'=>'sometimes\|nullable\|string\|max:1000'/);
    for (const page of ['CareerTrendSettings', 'DailyChallenge']) assert.match(read(`resources/js/pages/admin/${page}.tsx`), /<EditorialCoverSettings/);
});
test('both editorial paths use one metered queue job, no automatic replay, private storage and publication guard', () => {
    const job = read('app/Domain/DailyChallenge/Jobs/GenerateDailyChallengeCover.php');
    assert.match(job, /\['scenario_generate', 'trend_draft'\]/);
    assert.match(job, /if \(empty\(\$rules\['cover_enabled'\]\)\) \{ \$this->failQueued\('FEATURE_DISABLED'\); return/);
    assert.match(job, /\$meter->begin\(\$feature/);
    assert.match(job, /whereNull\('cover_status'\)/);
    assert.match(job, /\$tries = 1/);
    assert.match(job, /\$runtime->clearCredentialSelection\(\$slot\)/);
    const command = read('app/Console/Commands/PrepareCareerTrends.php');
    assert.match(command, /GenerateDailyChallengeCover::dispatch\(\(int\) \$id, 'trend_draft'\)/);
    const service = read('app/Domain/AI/Services/AiEditorialService.php');
    assert.match(service, /\$coverEnabled && \(\$draft->cover_status !== 'ready' \|\| ! \$cover\)/);
    assert.match(service, /'thumbnail' => \$url, 'hero' => \$url/);
    assert.match(read('routes/console.php'), /--trend.*Career Trends/);
});
