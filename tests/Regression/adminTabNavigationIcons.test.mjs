import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const page = name => read(`resources/js/pages/admin/${name}.tsx`);

test('all six public editors use the same icon-bearing section tabs', () => {
    const source = page('PublicPageEditor');
    assert.match(source, /<nav className="pm-course-content-tabs pm-public-page-tabs" aria-label="Page sections"/);
    assert.match(source, /<AdminTabLabel icon=\{key\}>\{label\}<\/AdminTabLabel>/);
    assert.match(source, /aria-current=\{props.section === key \? 'page' : undefined\}/);
    assert.match(source, /<AdminTabLabel icon="reports">Manage reports/);
    assert.match(source, /<SectionEditor key=\{`\$\{props.page\}:\$\{props.section\}:\$\{props.version\}`\}/);
});
test('legal navigation identifies the current document and retains a separate preview action', () => {
    const source = page('LegalPage');
    assert.match(source, /<nav[^>]+aria-label="Legal documents"/);
    for (const doc of ['terms','privacy']) {
        assert.ok(source.includes(`aria-current={document === '${doc}' ? 'page' : undefined}`));
        assert.ok(source.includes(`<AdminTabLabel icon="${doc}">`));
    }
    assert.match(source, /<\/nav>\s*<a href=\{`\/\$\{document\}`\}/);
});
test('existing admin section navigation receives semantic icons without changing routes or actions', () => {
    for (const name of ['TrendReportEditor','InterviewCatalog','AiUsageManagement','DailyChallenge','PageVisibility','AchievementBadges']) {
        assert.match(page(name), /<AdminTabLabel icon=/, name);
    }
    assert.match(page('PmpQuestionBank'), /<PmpManagementTabs/);
    assert.match(read('resources/js/components/admin/PmpManagementTabs.tsx'), /<AdminTabLabel icon=/);
    const component = read('resources/js/components/admin/AdminTabLabel.tsx');
    assert.match(component, /aria-hidden="true" focusable="false"/);
    assert.match(read('resources/css/pm-admin.css'), /\.pm-admin-content \.pm-public-page-tabs \{[^}]*overflow-x:auto/);
    assert.match(page('PostModeration'), /<Icon size=\{18\} aria-hidden="true"/);
    assert.match(page('LearningCourseEditor'), /lessonViewIcons/);
});
