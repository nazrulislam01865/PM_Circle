import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const editor = read('resources/js/pages/admin/PublicPageEditor.tsx');
const request = read('app/Http/Requests/Admin/UpdatePublicPageRequest.php');
const routes = read('routes/web.php');
const service = read('app/Support/Admin/PublicPageContent.php');
for (const [slug, component] of [['explore-ai', 'ExploreAi'], ['ai-resume-assistant', 'AiResumeAssistant']]) {
    const defaults = JSON.parse(read(`resources/js/data/${slug}.json`));
    const page = read(`resources/js/pages/public/${component}.tsx`);
    test(`${slug}: all sections are registered in admin and read from the existing cached service`, () => {
        assert.ok(editor.includes(`'${slug}':`));
        assert.ok(read('resources/js/layouts/admin/AdminLayout.tsx').includes(`/admin/public-pages/${slug}`));
        for (const section of Object.keys(defaults)) assert.ok(editor.includes(`['${section}',`));
        for (const [, list] of routes.matchAll(/whereIn\('page', \[([^\]]+)\]\)/g)) assert.ok(list.includes(`'${slug}'`));
        assert.ok(service.includes(`'${slug}'`));
        assert.match(service, /Cache::remember/);
        assert.match(page, /\{ content \}/);
        assert.doesNotMatch(page, /fetch\(|axios\.|dangerouslySetInnerHTML/);
    });
    test(`${slug}: initial content preserves local assets and consistent repeatable field shapes`, () => {
        for (const fields of Object.values(defaults)) {
            const rows = [fields, ...Object.values(fields).filter(Array.isArray).flat()];
            for (const row of rows) if (row.image) assert.ok(existsSync(new URL(`../../public${row.image}`, import.meta.url)), row.image);
            for (const list of Object.values(fields).filter(Array.isArray)) for (const row of list) assert.deepEqual(Object.keys(row).sort(), Object.keys(list[0]).sort());
        }
    });
}
test('uses existing editor, safe URL and image validation, repeaters, and revision locking', () => {
    assert.match(editor, /HomepageImageUploader/);
    assert.match(editor, /RepeatableItems/);
    assert.match(editor, /form\.transform/);
    assert.match(editor, /disabled=\{uploading \|\| form\.processing\}/);
    assert.match(request, /distinct:strict/);
    assert.match(request, /self::linkRule\(\)\(/);
    assert.match(request, /Storage::disk\('public'\)->url\('homepage\/'\)/);
    assert.match(request, /\$this->user\(\)\?->is_admin === true/);
    const controller = read('app/Http/Controllers/Admin/PublicPageController.php');
    assert.match(controller, /lockForUpdate/);
    assert.match(controller, /PublicPageContent::clear/);
});
