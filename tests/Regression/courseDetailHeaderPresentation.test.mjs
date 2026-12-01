import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const component = read('resources/js/components/learning/CourseDetail.tsx');
const page = read('resources/js/pages/learning/CourseShow.tsx');
const css = read('resources/css/pm-learning-course-detail.css');
const shared = read('resources/css/pm-workspace-tabs.css');

test('all six course section links have the specified icons and accessible active state', () => {
    for (const [key, icon] of Object.entries({overview:'LayoutGrid',curriculum:'BookOpen',practice:'ClipboardCheck',reviews:'Star',questions:'CircleHelp',resources:'Folder'})) {
        assert.match(component, new RegExp(`key: '${key}', label: '[^']+', icon: ${icon}`));
    }
    assert.match(component, /aria-current=\{active === key \? 'location' : undefined\}/);
    assert.match(component, /aria-controls=\{`course-\$\{key\}`\}/);
    assert.match(component, /<Icon aria-hidden="true" \/><span>\{label\}<\/span>/);
    assert.match(page, /useState<CourseDetailTab>\('overview'\)/);
    assert.match(page, /setActiveSection\(tab\);\s*target.focus/);
    assert.match(page, /<CourseDetailTabs onChange=\{jump\} active=\{activeSection === 'resources' && !\(canRead && resources.length\) \? 'overview' : activeSection\} showResources=\{canRead && resources.length > 0\}/);
});

test('course header uses aggregate rating stars, not placeholder reactions or pending text', () => {
    assert.match(component, /const reviewCount = course.reviewCount \?\? 0/);
    assert.match(component, /course.rating != null && reviewCount > 0 \? course.rating : null/);
    assert.match(component, /<RatingStars rating=\{rating\} showValue/);
    assert.doesNotMatch(component, /Your rating:|pending moderation/);
    assert.match(component, /<ThumbsUp[^>]*aria-hidden="true"/);
    assert.match(component, /<strong>\{recommendCount\}<\/strong>/);
    assert.doesNotMatch(component, /likesCount|likeCount/);
    assert.match(component, /<h1 id="pm-course-detail-title">\{course.title\}<\/h1>[\s\S]*?pm-course-detail-actions[\s\S]*?pm-course-detail-summary[\s\S]*?pm-course-detail-facts[\s\S]*?pm-course-detail-topic-row/);
});

test('details tabs use central typography, touch targets and blue underline, isolated from lesson navigation', () => {
    assert.match(component, /pm-course-detail-tabs pm-workspace-tabs/);
    assert.match(component, /pm-course-detail-tab pm-workspace-tab/);
    assert.match(shared, /\.pm-workspace-tabs > \.pm-workspace-tab \{[^}]*min-height: var\(--control-touch\)[^}]*var\(--pm-guide-text-control\)/);
    assert.match(shared, /border-bottom-color: var\(--pm-guide-blue\)/);
    assert.match(shared, /\.pm-workspace-tab:focus-visible/);
    assert.match(shared, /\.pm-workspace-tabs \{[^}]*flex-wrap: nowrap[^}]*justify-content: flex-start[^}]*gap: var\(--s5\)[^}]*overflow-x: auto/);
    assert.match(css, /\.pm-course-detail-heading \{[^}]*align-self: start/);
    assert.doesNotMatch(css, /\.pm-course-detail-tabs[^}]*justify-content: space-between/);
    assert.match(css, /\.pm-course-lesson-tabs > \.pm-guide-button.is-active \{ background: var\(--pm-guide-pale\)/);
});
