import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const config = JSON.parse(read('resources/js/components/loading/layouts.json'));
const pagesPath = new URL('resources/js/pages/', root);
const pages = readdirSync(pagesPath, { recursive: true }).filter(file => file.endsWith('.tsx')).map(file => file.replaceAll('\\', '/').slice(0, -4)).sort();
assert.deepEqual(Object.keys(config.pages).sort(), pages, 'All React pages must have a registered skeleton');
const css = read('resources/css/pm-loading.css');
const checkShape = (shape, seen = new Set()) => {
    if (typeof shape === 'string' && shape.startsWith('@')) {
        const name = shape.slice(1);
        assert.ok(config.fragments[name] && !seen.has(name), `Invalid fragment: ${name}`);
        checkShape(config.fragments[name], new Set([...seen, name]));
        return;
    }
    const [classes, children] = typeof shape === 'string' ? [shape, []] : shape;
    assert.equal(typeof classes, 'string');
    assert.ok(Array.isArray(children));
    for (const name of classes.split(' ')) assert.ok(css.includes(`.pm-sk-${name}`), `Missing class ${name}`);
    children.forEach(child => checkShape(child, seen));
};
Object.values(config.layouts).forEach(shape => checkShape(shape));
Object.values(config.fragments).forEach(shape => checkShape(shape));
for (const layout of Object.values(config.pages)) assert.ok(config.layouts[layout]);
for (const [pattern, layout] of config.routes) { assert.ok(config.layouts[layout]); new RegExp(pattern); }
for (const [layout, [selector, fragment]] of Object.entries(config.filters)) { assert.ok(config.layouts[layout] && selector && config.fragments[fragment]); }
const resolve = url => config.routes.find(([pattern]) => new RegExp(pattern).test(url))?.[1];
const expected = {
    '/': 'home', '/dashboard': 'member-home', '/learning': 'catalog', '/dashboard/learning': 'catalog', '/learning/courses/scrum': 'course-detail', '/dashboard/learning/courses/scrum/lessons/5': 'lesson', '/learning/my-learning': 'my-learning', '/learning/certificates': 'certificate-list', '/learning/certificates/abc': 'certificate', '/learning/skills-check': 'skills-check', '/learning/abc/modules/1/activities/2': 'activity', '/community': 'feed', '/posts/15': 'post-detail', '/members': 'member-directory', '/members/15': 'profile', '/daily-challenge': 'scenario-list', '/scenarios/test': 'scenario-detail', '/pm-trends': 'trend-list', '/pm-trends/report': 'article-detail', '/events': 'event-list', '/events/create': 'event-editor', '/events/test': 'event-detail', '/simulators': 'simulator-catalog', '/exam-simulator/pmp/details': 'simulator-detail', '/exams/pmp': 'exam-dashboard', '/exams/pmp/attempts/2': 'exam-take', '/exams/pmp/attempts/2/result': 'exam-result', '/exams/pmp/attempts/2/review': 'exam-review', '/interview-preparation/sessions/2': 'interview-practice', '/dashboard/resume-assistant': 'resume', '/ai-resume-assistant': 'resume-public', '/discover-pm': 'discover', '/explore-ai': 'explore-ai', '/admin': 'admin-dashboard', '/admin/learning/courses': 'admin-table', '/admin/learning/courses/create': 'admin-course-editor', '/admin/learning/courses/2/edit': 'admin-course-editor', '/admin/learning/courses/import/2/review': 'admin-course-editor', '/admin/learning/courses/import': 'admin-course-import', '/admin/learning/courses/import/2/finalize': 'admin-finalize', '/admin/ai/daily-challenge/workspace': 'admin-daily', '/admin/ai/usage-management': 'admin-ai-usage', '/admin/ai/refill-packages': 'admin-refills', '/admin/post-reports': 'admin-moderation', '/saved-courses': 'saved-courses', '/dashboard/features/insights': 'profile-insights', '/login': 'auth', '/register': 'signup', '/pricing': 'pricing',
};
for (const [url, layout] of Object.entries(expected)) assert.equal(resolve(url), layout, url);
for (const url of ['/ai/requests/abc', '/learning/editor-media/1/lesson/file.png', '/community/feed-page', '/exams/pmp/attempts/1/questions/2/ai-chat', '/admin/learning/courses/import/template', '/admin/ai/workspace/connection/pmp', '/events/host/1/registrants/download', '/exams/pmp/history', '/exams/pmp/ai-usage', '/admin/ai/usage', '/admin/ai/packages', '/admin/ai/editorial', '/admin/ai/prompts/lesson_ai_assistant']) assert.equal(resolve(url), undefined, url);
const controller = read('resources/js/components/loading/NavigationSkeleton.tsx');
assert.match(controller, /visit\.prefetch \|\| !visit\.showProgress \|\| visit\.async/);
assert.match(controller, /visit\.method !== 'get'/);
assert.match(controller, /detail\.visit\.id === currentId/);
assert.match(controller, /clearTimeout/);
assert.doesNotMatch(controller, /router\.(get|post|visit|reload|put|delete)\(|\bfetch\(/);
assert.match(css, /prefers-reduced-motion/);
assert.match(read('resources/views/initial-loading.blade.php'), /layouts\.json/);
assert.match(read('resources/js/app.tsx'), /<NavigationSkeleton \/>/);
assert.match(read('resources/css/app.css'), /pm-loading\.css/);
console.log(`PASS: ${pages.length} page mappings, ${Object.keys(config.layouts).length} layout definitions, ${Object.keys(expected).length} route checks, 13 non-page exclusions, shared lifecycle contracts`);
