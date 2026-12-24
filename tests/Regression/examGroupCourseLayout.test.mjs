import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { memberSidebarGroups, memberSidebarActive } from '../../resources/js/components/dashboard/memberSidebarNavigation.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('Exam Simulator parent is premium and only the two approved children remain', () => {
    const group = memberSidebarGroups[0].items.find(item => item.id === 'exams');
    assert.equal(group.premium, true);
    assert.deepEqual(group.children.map(({id, href, premium}) => [id, href, premium]), [['pmp','/exams/pmp',true],['scrum','/exams/scrum',true]]);
    assert.equal(memberSidebarActive('/exams/scrum'), 'scrum');
    assert.match(read('resources/js/components/dashboard/DashboardSidebar.tsx'), /if \(entry\.premium && !access\?\.examSimulator\) return renderItem/);
});

test('member simulator routes use the same server plan rule and public Scrum link redirects members', () => {
    const access = read('app/Domain/Billing/Queries/MemberFeatureAccess.php');
    assert.match(access, /function allowsExamSimulator[\s\S]*?return self::allows\(\$plan, 'plus'\)/);
    assert.match(access, /'examSimulator' => self::allowsExamSimulator\(\$plan\)/);
    for (const name of ['PmpExamController','PmpAiUsageController','PmpQuestionChatController','ScrumSimulatorController']) {
        assert.match(read(`app/Http/Controllers/Exam/${name}.php`), /MemberFeatureAccess::allowsExamSimulator/);
    }
    assert.match(read('routes/web.php'), /Route::get\('\/exams\/scrum',/);
    assert.match(read('app/Http/Controllers/Exam/ScrumSimulatorController.php'), /to_route\('exams.scrum.index'\)/);
});

test('authenticated guide-layout pages retain the same shared button and field scope', () => {
    const layout = read('resources/js/layouts/pm/PublicLayout.tsx');
    // The authenticated wrapper keeps both its common styles and the outer-canvas marker.
    // Guide fields/buttons stay scoped to guide pages; the public/admin fallback does not opt in.
    const [memberBranch, publicBranch] = layout.split('const isGuest = !auth?.user;');
    assert.match(memberBranch, /if \(auth\?\.user && !auth\.user\.is_admin && memberShell/);
    const classTemplate = memberBranch.match(/<div className=\{`([^`]+)`\}><PublicPageBannerContext\.Provider/)?.[1];
    assert.ok(classTemplate, 'member page class template exists in the authenticated render branch');
    const [always, guideOnly] = classTemplate.split('${');
    for (const name of ['pm-member-public-content', 'pm-member-page-surface']) {
        assert.ok(always.trim().split(/\s+/).includes(name), name + ' must be unconditional');
    }
    assert.doesNotMatch(always, /pm-guide-public-shell/);
    assert.equal(guideOnly, "guideLayout ? ' pm-guide-public-shell' : ''}");
    assert.doesNotMatch(publicBranch, /pm-member-page-surface/);
    const css = read('resources/css/pm-learning-public.css');
    assert.match(css, /\.pm-learn-v3-sidebar \{ display: grid; grid-template-columns: minmax\(0,1\.6fr\)/);
    assert.match(css, /container: learning-catalog \/ inline-size/);
    assert.match(css, /@container learning-catalog \(max-width: 43\.75rem\)/);
    assert.doesNotMatch(css, /\.pm-learn-v3-detail-link \{[^}]*min-height/);
});
