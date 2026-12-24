import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
test('selected ratio is sent to server and mismatches rejected before paid probe', () => {
    const ui = read('resources/js/components/admin/ai/EditorialImageConnectionPicker.tsx');
    const controller = read('app/Http/Controllers/Admin/AI/AiWorkspaceController.php');
    assert.match(ui, /JSON.stringify\(\{model,size,ratio,/);
    assert.match(ui, /!sameRatio\(size,ratio\)/);
    assert.ok(controller.indexOf('EditorialImageConnection::ratioMatches') < controller.indexOf('$credentials->probe(EditorialImageConnection::SLOT'));
});
test('worker uses saved model and size, reports actual pixels, rejects before storage', () => {
    const job = read('app/Domain/DailyChallenge/Jobs/GenerateDailyChallengeCover.php');
    assert.match(job, /\$configuration = \$connection->configuration\(\);/);
    assert.match(job, /\$size = \$configuration\['size'\];/);
    assert.doesNotMatch(job, /cover_size|ratioMatches\(\$size, '16:10'\)/);
    assert.match(job, /EditorialImageConnection::sizeError\(\$size, \$model\)/);
    assert.match(job, /EditorialImageConnection::request\(\$model, \$prompt, \$size\)/);
    assert.doesNotMatch(read('app/Http/Requests/Admin/UpdateCareerTrendSettingsRequest.php'), /'cover_size'/);
    assert.doesNotMatch(read('app/Domain/Careers/Services/CareerTrendArticleTemplate.php'), /16:10/);
    assert.match(job, /'requested_size' => \$size/);
    assert.match(job, /'returned_size' => \$actualSize/);
    assert.match(job, /Required canvas:/);
    assert.ok(job.indexOf('if ($imageError !== null) throw') < job.indexOf("Storage::disk('local')->put($path, $bytes)"));
    assert.match(read('resources/js/components/admin/career-trends/TrendDraftWorkspace.tsx'), /Requested:.*Returned:/);
});
test('generated listing image is not cropped and detail retains 400px no-crop display', () => {
    assert.match(read('resources/css/pm-trends-public.css'), /img\.pm-trend-generated-cover\s*\{[^}]*height: auto;[^}]*aspect-ratio: auto;[^}]*object-fit: contain/);
    assert.match(read('resources/css/pm-trends-detail.css'), /height: 400px; aspect-ratio: auto; object-fit: contain/);
    assert.match(read('resources/js/components/trends/TrendShared.tsx'), /pm-trend-generated-cover/);
});
