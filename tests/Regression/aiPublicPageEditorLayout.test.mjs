import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const editor = read('resources/js/pages/admin/PublicPageEditor.tsx');
const css = read('resources/css/pm-admin.css');

test('both AI page editors opt into the existing admin tab design and keep link navigation', () => {
    assert.match(editor, /isEditorialPage = \(page: Page\) => page === 'explore-ai' \|\| page === 'ai-resume-assistant'/);
    assert.match(editor, /<nav className="pm-course-content-tabs pm-public-page-tabs" aria-label="Page sections"/);
    assert.match(editor, /<AdminTabLabel icon=\{key\}>\{label\}<\/AdminTabLabel>/);
    assert.match(editor, /aria-current=\{props.section === key \? 'page' : undefined\}/);
    assert.match(css, /\.pm-course-content-tabs :is\(button,\.pm-public-page-tab\)\.is-active\{border-bottom-color:var\(--blue\)/);
    assert.match(css, /\.pm-public-page-tabs > \.pm-public-page-tab:focus-visible/);
});
test('editor fields reuse the responsive grid and keep long content full width', () => {
    assert.match(editor, /pm-admin-form-content pm-admin-field-grid pm-public-page-fields/);
    assert.match(editor, /fullWidth = bodyFields\.has\(key\)/);
    assert.match(css, /\.pm-public-page-fields > :is\(\.pm-public-page-field-wide,\.pm-admin-visibility,\.pm-admin-ai-illustration,\.pm-admin-repeater\) \{ grid-column: 1 \/ -1;/);
    assert.match(css, /@container \(max-width: 40rem\)\s*\{\s*\.pm-public-page-editor \.pm-public-page-fields/);
    assert.match(css, /grid-template-columns: minmax\(0,1fr\)/);
});
test('resume CTA button labels and links are paired without discarding additional fields', () => {
    const order = editor.match(/'ai-resume-assistant': \{ cta: \[([^\]]+)\] \}/)[1].match(/'([^']+)'/g).map(s => s.slice(1,-1));
    const defaults = JSON.parse(read('resources/js/data/ai-resume-assistant.json')).cta;
    assert.deepEqual([...order].sort(), Object.keys(defaults).sort());
    for (const prefix of ['member','plan','imports','register','login']) assert.equal(order.indexOf(`${prefix}Href`), order.indexOf(`${prefix}Label`)+1);
    assert.match(editor, /entries\.filter\(\(\[key\]\) => !order\.includes\(key\)\)/);
});
test('save and public preview are right aligned and existing save guard is retained', () => {
    assert.match(css, /\.pm-public-page-editor \.pm-public-page-actions \{ justify-content: flex-end;/);
    assert.match(editor, /disabled=\{form.processing \|\| uploading \|\| !form.isDirty\}/);
    assert.match(editor, /target="_blank" rel="noopener noreferrer">View public page/);
    assert.match(editor, /form\.put\(`\/admin\/public-pages\/\$\{page\}\/\$\{section\}`/);
});

test('editorial preview precedes the primary save action without changing other editors', () => {
    const actions = editor.match(/<div className=\{`pm-event-editor-actions\$\{editorial[^]*?<\/div>/)[0];
    const preview = actions.indexOf('{editorial && <a');
    const save = actions.indexOf('<button type="submit"');
    const otherPreview = actions.indexOf('{!editorial && <Link');
    assert.ok(preview >= 0 && save > preview && otherPreview > save);
});
