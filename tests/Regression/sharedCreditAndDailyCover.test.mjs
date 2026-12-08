import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('member views use the same central credit summary and no legacy PMP allocation', () => {
    for (const path of ['app/Domain/Billing/Queries/MemberPlanUsage.php','app/Domain/Dashboard/Queries/DashboardOverview.php','app/Http/Controllers/Exam/PmpExamController.php','app/Http/Controllers/Exam/PmpAiUsageController.php','app/Http/Controllers/Settings/AccountSettingsController.php']) {
        assert.match(read(path), /MemberAiUsage/);
        assert.doesNotMatch(read(path), /PmpAiUsageReadModel/);
    }
    const wallet = read('app/Domain/AI/Services/AiCreditService.php');
    assert.match(wallet, /'allocated' => \$available \+ \$used \+ \$reserved/);
    assert.match(read('app/Domain/AI/Services/MemberAiUsage.php'), /SUM\(final_charge\)/);
});

test('cover generation uses a bounded unique editorial job and validates image before storage', () => {
    const job = read('app/Domain/DailyChallenge/Jobs/GenerateDailyChallengeCover.php');
    assert.match(job, /ShouldQueue, ShouldBeUnique/);
    assert.match(job, /\$tries = 1/);
    assert.match(job, /whereNull\('cover_status'\)/);
    const connection = read('app/Domain/AI/Services/EditorialImageConnection.php');
    assert.match(job, /EditorialImageConnection::parameters\(\)/);
    assert.match(job, /EditorialImageConnection::validImage\(\$bytes\)/);
    assert.match(connection, /'size'=>'1536x1024'/);
    assert.match(connection, /'output_format'=>'webp'/);
    assert.match(connection, /getimagesizefromstring/);
    assert.match(connection, /\$dimensions\[0\] === 1536 && \$dimensions\[1\] === 1024/);
    assert.match(job, /\$meter->begin/);
    assert.match(job, /\$meter->unknown/);
    assert.match(job, /Storage::disk\('local'\)->put/);
    assert.doesNotMatch(job, /Storage::disk\('public'\)/);
    const editorial = read('app/Domain/AI/Services/AiEditorialService.php');
    assert.match(editorial, /COVER_IMAGE_NOT_READY/);
    assert.match(editorial, /disk\('public'\)->put/);
    assert.match(read('routes/console.php'), /where\('cover_status', 'failed'\)/);
});

test('topic rotation considers queued assignments and the current template remains authoritative', () => {
    const brief = read('app/Domain/DailyChallenge/Services/DailyChallengeGenerationBrief.php');
    assert.match(brief, /ai_editorial_drafts as d/);
    assert.match(brief, /editorial_brief'\] \?\? \[\]/);
    assert.match(brief, /\$brief\['primary_topic'\]/);
    assert.match(brief, /\$pool\[\(\$offset \+ \$step\) % count\(\$pool\)\]/);
    assert.match(brief, /TOPIC_COOLDOWN/);
    assert.match(read('app/Domain/AI/Services/AiGateway.php'), /authoritative editorial guidance/);
});
