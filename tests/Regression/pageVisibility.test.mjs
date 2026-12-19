import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = readFileSync(new URL('../../resources/js/components/availability/pageVisibility.ts', import.meta.url), 'utf8').replace(/^import .*;\r?\n/gm, '');
const mod = { exports: {} };
new Function('module', 'exports', ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(mod, mod.exports);
const { blockedPage, discoveryLinkStyles } = mod.exports;
const origin = 'https://pmwaypoint.com';
const rules = [{key:'trends',title:'Trends',paths:['/pm-trends/*'],reason:'Not ready'}, {key:'resume',title:'Resume',paths:['/settings/profile?tab=assistant'],reason:'Disabled'}, {key:'home',title:'Home',paths:['/'],reason:'Disabled'}];
for (const [url, key] of [['/pm-trends','trends'],['/pm-trends/a?x=1','trends'],['/pm-trends/','trends'],['/pm-trends-other',undefined],['/settings/profile?tab=assistant&x=2','resume'],['/settings/profile?tab=overview',undefined],['/settings/profile?tab=assistant&tab=overview',undefined],['/settings/profile?tab=overview&tab=assistant','resume'],['https://other.example/pm-trends',undefined],['#section',undefined],['/','home'],['/login',undefined],['/pm%2Dtrends','trends']]) {
    test(`match ${url}`, () => assert.equal(blockedPage(rules,url,origin)?.key,key));
}
test('no disabled rules',()=>assert.equal(blockedPage([], '/pm-trends',origin),undefined));
test('discovery selectors preserve contextual links and do not match every root-relative link',()=>{
    const css=discoveryLinkStyles(rules,origin);
    assert.ok(css.includes('[href^="/pm-trends/"]'));
    assert.ok(css.includes('[data-page-reference]'));
    assert.ok(css.includes('p a'));
    assert.ok(!css.includes('[href^="/"]'));
    assert.ok(!css.includes('Not ready'));
    assert.equal(discoveryLinkStyles([],origin),'');
});
const detailRules = [
    {key:'lesson',paths:['/learning/courses/{segment}/lessons/{id}/*']},
    {key:'event',paths:['/events/{event}','/events/{event}/register','/events/{event}/comments']},
    {key:'paths',paths:['/learning/{path}']},
    {key:'result',paths:['/exams/pmp/attempts/{id}/result']},
];
for (const [url,key] of [
    ['/learning/courses/scrum/lessons/2','lesson'],['/learning/courses/scrum/lessons/2/notes','lesson'],
    ['/learning/courses/scrum',undefined],['/learning/courses/scrum/lessons/not-a-number',undefined],
    ['/events/annual-meeting','event'],['/events/host','event'],['/events/create',undefined],['/events/host/2/registrants',undefined],
    ['/learning/a-path','paths'],['/learning/my-learning',undefined],['/learning/certificates',undefined],
    ['/exams/pmp/attempts/10/result','result'],['/exams/pmp/attempts/10/review',undefined],
]) test(`detail match ${url}`,()=>assert.equal(blockedPage(detailRules,url,origin)?.key,key));
test('admin visibility uses button-based switches and searches across categories',()=>{
    const editor=readFileSync(new URL('../../resources/js/pages/admin/PageVisibility.tsx',import.meta.url),'utf8');
    const toggle=readFileSync(new URL('../../resources/js/components/admin/AdminToggleSwitch.tsx',import.meta.url),'utf8');
    assert.ok(editor.includes('AdminToggleSwitch'));
    assert.ok(!editor.includes('type="checkbox"'));
    assert.ok(toggle.includes('type="button" role="switch" aria-checked={checked}'));
    assert.ok(editor.includes('pages.filter(page => !page.locked)'));
    assert.ok(editor.includes("term !== '' || open.includes(key)"));
    assert.ok(editor.includes('aria-expanded={expanded}'));
    assert.ok(editor.includes('useState<string[]>([])'), 'every module, and the protected list, starts collapsed');
    assert.ok(editor.includes('Expand all') && editor.includes('Collapse all'));
    assert.ok(editor.includes('Full ${title} module'));
    assert.ok(editor.includes('Hidden by parent'));
});

test('page visibility save action is sticky and right aligned without changing other editors',()=>{
    const editor=readFileSync(new URL('../../resources/js/pages/admin/PageVisibility.tsx',import.meta.url),'utf8');
    const css=readFileSync(new URL('../../resources/css/pm-admin.css',import.meta.url),'utf8');
    const rule=css.match(/\.pm-page-visibility-editor > \.pm-public-page-actions\s*\{([^}]+)\}/)?.[1] ?? '';
    assert.match(rule,/position:\s*sticky/);
    assert.match(rule,/bottom:\s*env\(safe-area-inset-bottom, 0px\)/);
    assert.match(rule,/justify-content:\s*flex-end/);
    assert.match(rule,/background:\s*var\(--surface\)/);
    assert.match(editor,/type="submit" disabled=\{!form.isDirty \|\| form.processing\}/);
});

test('hidden event family filters the catalog and all event links without affecting admin management', () => {
    const eventRules = [{ key: 'events', title: 'Events', paths: ['/events/*'], reason: 'Events are unavailable.' }];
    for (const href of ['/events', '/events?search=workshop', '/events/create', '/events/example-event', '/events/example-event/register', '/events/example-event/comments', '/events/host/12/registrants/download']) {
        assert.equal(blockedPage(eventRules, href, origin)?.key, 'events');
    }
    for (const href of ['/admin/events', '/admin/events/create', '/events-other']) {
        assert.equal(blockedPage(eventRules, href, origin), undefined);
    }
    assert.match(discoveryLinkStyles(eventRules, origin), /\[href="\/events"\]/);
    assert.match(discoveryLinkStyles(eventRules, origin), /\[href\^="\/events\/"\]/);
});

test('public availability no longer exempts administrator accounts', () => {
    const middleware = readFileSync(new URL('../../app/Http/Middleware/EnforcePageVisibility.php', import.meta.url), 'utf8');
    const shared = readFileSync(new URL('../../app/Http/Middleware/HandleInertiaRequests.php', import.meta.url), 'utf8');
    const service = readFileSync(new URL('../../app/Support/Admin/PageVisibility.php', import.meta.url), 'utf8');
    assert.match(middleware, /if \(\$request->is\('admin', 'admin\/\*'\)\)/);
    assert.doesNotMatch(middleware, /is_admin/);
    const visibilityProp = shared.split('\n').find(line => line.includes("'pageVisibility' =>"));
    assert.ok(visibilityProp?.includes("$request->is('admin', 'admin/*') ? []"));
    assert.doesNotMatch(visibilityProp, /is_admin/);
    assert.doesNotMatch(service, /is_admin/);
});
