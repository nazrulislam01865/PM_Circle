import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
test('three AI screens share Career Trends design tokens and admin controls', () => {
    const shared = read('resources/js/components/admin/ai/SettingsShared.tsx');
    assert.match(read('resources/css/app.css'), /@import '\.\/pm-career-trend-settings\.css'/);
    assert.match(shared, /pm-career-settings-panel/);
    for (const page of ['DailyChallenge','PmpAiSettings']) {
        const src = read(`resources/js/pages/admin/${page}.tsx`);
        for (const pattern of [/<AdminLayout/, /<ConnectionPanel/, /<Actions/, /pm-career-settings-grid/, /form.put/]) assert.match(src, pattern);
        assert.doesNotMatch(src, /localStorage|api_key\s*:/);
    }
});
test('PMP settings update only existing tutor enable flags and allowlisted models', () => {
    const controller = read('app/Http/Controllers/Admin/AI/FeatureSettingsController.php');
    const update = controller.slice(controller.indexOf('public function updatePmp'), controller.indexOf('public function courseAssistant'));
    assert.match(update, /ai.manage_features/);
    assert.match(update, /lockForUpdate/);
    assert.match(update, /ai_prompt_versions/);
    assert.match(update, /ai_model_prices/);
    assert.doesNotMatch(update, /pmp_exam_settings|pmp_exam_questions|ai_chat_limit_policies|credit_tariff/);
    assert.match(read('resources/js/pages/admin/PmpQuestionBank.tsx'), /<PmpManagementTabs/);
    assert.match(read('resources/js/components/admin/PmpManagementTabs.tsx'), /AI settings/);
});
test('retired automated checking cannot execute queued AI calls', () => {
    for (const name of ['CheckCommunityPost','CheckCommunityComment']) assert.match(read(`app/Domain/AI/Jobs/${name}.php`), /public function handle\(\): void \{\}/);
});
test('connection checks use the feature-specific server keys and never return a key', () => {
    const service = read('app/Domain/AI/Services/FeatureConnectionStatus.php');
    for (const key of ['daily_challenge_api_key','api_key']) assert.ok(service.includes(`, '${key}')`));
    assert.match(service, /->primarySecret\(/);
    assert.match(read('app/Domain/AI/Services/AiFeatureRouting.php'), /->selectCredential\(/);
    assert.match(read('app/Domain/AI/Services/AiCredentialDiagnostic.php'), /withoutRedirecting/);
    assert.match(service, /hash_hmac/);
    assert.doesNotMatch(service.slice(service.indexOf('private function base('), service.indexOf('public function test(')), /'key'\s*=>/);
});
test('feature and editorial settings use the existing active verified administrator role', () => {
    const access = read('app/Domain/AI/Services/AiAdminAccess.php');
    const roleGuard = access.indexOf('$actor->is_admin !== true');
    const roleCheck = access.indexOf('in_array($permission, self::ROLE_PERMISSIONS, true)');
    const separateGrants = access.indexOf("DB::table('ai_admin_permissions')");
    assert.ok(roleGuard >= 0 && roleGuard < roleCheck && roleCheck < separateGrants);
    assert.match(access, /\$actor->status !== 'active' \|\| \$actor->email_verified_at === null/);
    for (const permission of ['ai.manage_features', 'ai.manage_editorial', 'ai.manage_packages']) {
        assert.ok(access.slice(access.indexOf('private const ROLE_PERMISSIONS'), access.indexOf('public function allows')).includes(`'${permission}'`));
    }
    assert.match(access, /where\('user_id', \$actor->id\)->where\('permission', \$permission\)->exists\(\)/);
    const daily = read('resources/js/pages/admin/DailyChallenge.tsx');
    assert.match(daily, /label="Scenario title guidance"/);
    assert.match(daily, /setData\('generation_title_hint'/);
    assert.doesNotMatch(daily, /label="Title direction"/);
});
