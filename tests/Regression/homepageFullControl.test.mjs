import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { shouldShowSiteFooter } from '../../resources/js/components/pm/siteFooterVisibility.ts';
const read = filename => readFileSync(new URL(`../../${filename}`, import.meta.url), 'utf8');
const archived = JSON.parse(execFileSync('php', ['-r', `echo json_encode(require ${JSON.stringify(new URL('../../config/homepage-v2.php', import.meta.url).pathname)});`], {encoding:'utf8'}));
const defaults = JSON.parse(read('resources/content/homepage-growth.json'));
const sections = read('resources/js/components/admin/homepage-sections.ts');
const editor = read('resources/js/pages/admin/Homepage.tsx');
const fields = read('resources/js/components/admin/HomepageFields.tsx');
const controller = read('app/Http/Controllers/Admin/HomepageController.php');
const request = read('app/Http/Requests/Admin/UpdateHomepageRequest.php');
const publicHome = read('resources/js/pages/public/Home.tsx');
const homeController = read('app/Http/Controllers/PublicSite/HomeController.php');
const expected = ['hero','activity','scenario','trends','resume','ai_features','courses','community_intro','community','members','habits','certification','events','join'];

test('admin section registry and canonical defaults match all current homepage sections in order', () => {
    assert.deepEqual(Object.keys(defaults), expected);
    assert.deepEqual([...sections.matchAll(/key: '([^']+)'/g)].map(x=>x[1]), expected);
    assert.match(editor, /defaults\[selected\]/);
    for (const key of expected.filter(k=>!['community_intro','scenario'].includes(k))) assert.ok(publicHome.includes(`visible('${key}')`),key);
    assert.match(read('resources/js/components/home/v2/HomeCommunity.tsx'), /content.community_intro.enabled/);
    assert.match(publicHome, /visible\('scenario'\)/);
    for (const key of ['career_features','careers','pathway']) assert.ok(!Object.hasOwn(defaults,key));
});

test('editor supports list reordering, real image previews and independently saving one section', () => {
    assert.match(editor, /section:selected,content:draft/);
    assert.match(editor, /<RepeatableItems/);
    assert.match(fields, /fallbackImage/);
    assert.match(fields, /Move item/);
    assert.match(controller, /lockForUpdate\(\)/);
    assert.match(controller, /\$content\['homepage_growth'\]\[\$validated\['section'\]\] = \$section/);
    assert.match(controller, /revision !== \(int\) \$validated\['version'\]/);
});

test('released Home exposes its real copy, images and icons, not the archived slider and AI grid', () => {
    assert.equal(defaults.hero.title,'Get better.');
    assert.equal(defaults.scenario.steps.length,3);
    assert.equal(defaults.habits.items.length,3);
    assert.equal(defaults.hero.image,'');
    assert.equal(defaults.habits.items[0].icon_image,'');
    assert.equal(archived.hero.slides.length,3);
    assert.ok(!('slides' in defaults.hero) && !('cards' in defaults.ai_features) && !('skills' in defaults));
    assert.ok(read('resources/js/components/home/v2/HomePractice.tsx').includes('content.example_icon_image'));
    assert.ok(publicHome.includes('fallbackImage={content.trends.image}'));
});

test('public homepage uses the single existing shared footer and editor', () => {
    assert.equal(shouldShowSiteFooter('/'),true);
    assert.equal(shouldShowSiteFooter('/home'),true);
    assert.equal(shouldShowSiteFooter('/dashboard'),false);
    assert.equal(shouldShowSiteFooter('/exams/pmp/attempts/5'),false);
    assert.ok(!Object.hasOwn(defaults,'footer'));
    assert.match(editor,/applicationUrl\("\/admin\/footer"\)/);
    assert.match(read('resources/js/layouts/pm/PublicLayout.tsx'), /<SiteFooter/);
});

test('strict server validation and bounded live-data queries follow independently enabled sections', () => {
    assert.match(request,/HomepageMasterData::isAllowedNewValue/);
    assert.match(request,/array:.*array_keys\(\$shape\)/);
    assert.match(request,/Rule::in\(array_keys\(\$sections\)\)/);
    assert.match(request,/public function authorize/);
    for (const key of ['courses','community','members','events']) assert.ok(homeController.includes(`$visible('${key}')`));
    assert.match(homeController,/\$presentation\['courses'\]\['limit'\]/);
    assert.match(homeController,/\$presentation\['events'\]\['limit'\]/);
    assert.match(homeController,/\$presentation\['community'\]\['limit'\]/);
});
