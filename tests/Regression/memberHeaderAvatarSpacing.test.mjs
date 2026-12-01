import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

test('the shared account header reads the authenticated photo rather than a route projection', () => {
    const header = read('resources/js/components/dashboard/DashboardHeader.tsx');
    assert.match(header, /const user = page\.props\.auth\?\.user/);
    assert.match(header, /user\?\.avatar_path !== undefined \? user\.avatar_path : user\?\.avatar !== undefined \? user\.avatar : avatar/);
    assert.match(header, /<DashboardAvatar name=\{accountName\}.*src=\{accountAvatar\}/);
    assert.match(read('resources/js/components/dashboard/MemberCompactHeader.tsx'), /<DashboardHeader/);
    assert.match(read('resources/js/components/dashboard/MemberHomeHeader.tsx'), /<DashboardHeader/);
    assert.match(read('app/Http/Middleware/HandleInertiaRequests.php'), /'avatar_path' => \$request->user\(\)->is_admin \? null : \$request->user\(\)->loadMissing\('profile'\)->profile\?->avatar_path/);
});

test('exam and learning shell projection includes the same avatar URL without another query', () => {
    const projection = read('app/Domain/Learning/Queries/LearningOverview.php').split('public function publicPaths')[0];
    assert.match(projection, /\$user->loadMissing\('profile'\)/);
    assert.match(projection, /'id' => \$user->getKey\(\)/);
    assert.match(projection, /'avatar_path' => \$user->profile\?->avatar_path/);
    assert.match(read('app/Http/Controllers/Exam/PmpExamController.php'), /'shell' => \$overview->shell\(\$request->user\(\)\)/);
    assert.match(read('resources/js/components/exam/ExamShared.tsx'), /<MemberDashboardLayout dashboard=\{shell\}/);
});

test('scenario library has no extra member-only top inset after the shared breadcrumb', () => {
    const member = read('resources/css/pm-member-pages.css');
    const body = read('resources/css/pm-member-body.css');
    const course = read('resources/css/pm-course-workspace.css');
    const crumb = read('resources/css/pm-member-breadcrumb.css');
    assert.match(member, /\.pm-dashboard \.pm-member-public-content \.pm-challenge-container \{[^}]*padding: 0 0 var\(--space-8\)/);
    assert.doesNotMatch(body, /:is\([^)]*\.pm-challenge-container[^)]*\)\s*\{[^}]*padding-block-start/);
    assert.match(course, /\.pm-dash-body \.pm-course-workspace > \.pm-learn-v3-wrap \{ padding-block: 0 var\(--s4\)/);
    assert.match(crumb, /margin: 0 0 var\(--pm-guide-s4\)/);
    assert.match(member, /\.pm-challenge-heading-row p \{ margin-block-start: var\(--pm-guide-s2\)/);
    assert.match(read('resources/css/pm-daily-challenge.css'), /\.pm-challenge-container \{\s*padding-block: var\(--s5\) var\(--s10\)/);
});
