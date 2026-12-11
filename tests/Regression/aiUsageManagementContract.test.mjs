import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('AI usage dashboard is authenticated, admin-only and read-only', () => {
    const routes = read('routes/web.php');
    const controller = read('app/Http/Controllers/Admin/AI/AiUsageDashboardController.php');
    assert.match(routes, /middleware\(\['auth', 'pm\.admin', 'verified'/);
    assert.match(routes, /usage-management', \[\$dashboard, 'index'\]/);
    assert.match(controller, /authorize\(\$request->user\(\), 'ai\.view_reports'\)/);
    assert.match(controller, /authorizeMemberLookup/);
    assert.match(controller, /'ai\.manage_credits' : 'ai\.manage_quotas'/);
    assert.doesNotMatch(controller, /DB::table\('ai_admin_permissions'\)/);
    assert.match(controller, /orderByDesc\('id'\)->limit\(15\)/);
    assert.doesNotMatch(controller, /payload_encrypted|result_encrypted/);
});

test('admin page reuses existing audited mutation endpoints instead of changing the ledger directly', () => {
    const page = read('resources/js/pages/admin/AiUsageManagement.tsx');
    for (const route of ['/admin/ai/chat-limits/policies', '/admin/ai/chat-limits/overrides', '/admin/ai/allowances', '/admin/ai/credits/grants']) {
        assert.ok(page.includes(route), `Missing ${route}`);
    }
    assert.match(page, /'X-CSRF-TOKEN': token/);
    assert.match(page, /role="progressbar"/);
    assert.match(page, /'reports'/);
});

test('new UI and CSS reuse the approved admin shell and navigation', () => {
    const layout = read('resources/js/layouts/admin/AdminLayout.tsx');
    const page = read('resources/js/pages/admin/AiUsageManagement.tsx');
    const appCss = read('resources/css/app.css');
    assert.match(layout, /AI usage management/);
    assert.match(page, /<AdminLayout/);
    assert.match(appCss, /@import '\.\/pm-admin-ai-usage\.css';/);
    assert.match(page, /'Member usage & overrides'/);
    assert.match(page, /'Reports & audit'/);
});

test('AI permission provisioning demands explicit confirmation and is audited', () => {
    const command = read('app/Console/Commands/AuthorizeAiUsageAdmin.php');
    assert.match(command, /\{--confirm/);
    assert.match(command, /\$this->option\('confirm'\)/);
    assert.match(command, /is_admin', true/);
    assert.match(command, /permission\.grant/);
    assert.match(command, /insertOrIgnore/);
});

test('Plus and Pro have independent plan and credit editors with explicit token labels', () => {
    const page = read('resources/js/pages/admin/AiUsageManagement.tsx');
    const editor = read('resources/js/components/admin/ai/AiAllocationEditors.tsx');
    assert.match(page, /latestAllowances\.map\(\(\{ plan, record, upcoming \}\)/);
    assert.match(page, /<AiPlanPolicyEditor plan=\{plan\}/);
    assert.match(page, /<AiMonthlyCreditEditor plan=\{plan\}/);
    assert.match(editor, /plan_code: plan, feature_scope: scope/);
    assert.match(editor, /Tokens \/ billing cycle/);
    assert.match(page, /Grant extra AI credits/);
    assert.match(page, /pm-ai-admin-token-summary/);
});

test('feature selector uses existing accessible Radix UI instead of native overlay', () => {
    const editor = read('resources/js/components/admin/ai/AiAllocationEditors.tsx');
    const page = read('resources/js/pages/admin/AiUsageManagement.tsx');
    assert.match(editor, /SelectTrigger aria-label=\{label\}/);
    assert.match(editor, /SelectContent position="popper"/);
    assert.match(page, /<AiFeatureSelect value=\{override\.feature_scope/);
    assert.match(editor, /Ask AI \/ Course Assistant/);
});

test('audit reasons remain required but have no eight-character minimum', () => {
    const page = read('resources/js/pages/admin/AiUsageManagement.tsx');
    const editor = read('resources/js/components/admin/ai/AiAllocationEditors.tsx');
    const quotas = read('app/Http/Controllers/Admin/AI/AiQuotaAdminController.php');
    const credits = read('app/Http/Controllers/Admin/AI/AiCreditAdminController.php');
    assert.doesNotMatch(page, /minLength=\{8\}/);
    assert.doesNotMatch(editor, /minLength=\{8\}/);
    assert.doesNotMatch(quotas, /'reason' => \['required', 'string', 'min:8'/);
    assert.doesNotMatch(credits, /'reason' => \['required', 'string', 'min:8'/);
    assert.match(quotas, /'reason' => \['required', 'string', 'max:500'\]/);
    assert.match(credits, /'reason' => \['required', 'string', 'max:500'\]/);
});

test('AI usage refresh uses Inertia reload options supported by the installed router', () => {
    const page = read('resources/js/pages/admin/AiUsageManagement.tsx');
    assert.match(page, /router\.reload\(\{ only: \['totals', 'byFeature', 'policies', 'overrides', 'allowances', 'audit', 'featureLimits', 'providerUsage'\] \}\)/);
    assert.doesNotMatch(page, /router\.reload\(\{[^}]*preserveScroll/s);
});

test('AI allocation and budget capabilities inherit the verified admin role without permission-row lookups', () => {
    const access = read('app/Domain/AI/Services/AiAdminAccess.php');
    const role = access.slice(access.indexOf('private const ROLE_PERMISSIONS'), access.indexOf('public function allows'));
    for (const permission of ['ai.view_reports', 'ai.manage_quotas', 'ai.manage_credits']) assert.ok(role.includes(`'${permission}'`));
    assert.match(access, /\$actor->is_admin !== true \|\| \$actor->status !== 'active' \|\| \$actor->email_verified_at === null/);
    assert.match(access, /in_array\(\$permission, self::ROLE_PERMISSIONS, true\)\) \{\s*return true;/);
    assert.match(access, /abort_unless\(\$this->allows\(\$actor, \$permission\), 403/);
    for (const permission of ['ai.manage_prompts', 'ai.manage_prices']) assert.ok(role.includes(`'${permission}'`));
    for (const name of ['AiUsageDashboardController', 'AiWorkspaceController', 'FeatureSettingsController']) {
        const controller = read(`app/Http/Controllers/Admin/AI/${name}.php`);
        assert.match(controller, /\$access->allows\(\$request->user\(\), 'ai.manage_quotas'\)/);
        assert.doesNotMatch(controller, /DB::table\('ai_admin_permissions'\)/);
    }
});
