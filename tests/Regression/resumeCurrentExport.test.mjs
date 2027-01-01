import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/account/ResumeAssistant.tsx');
const client = read('resources/js/components/profile/resumeExport.ts');
const server = read('app/Http/Controllers/Account/ResumeAssistantController.php');
const exporter = read('app/Domain/Identity/Services/ResumeExport.php');
const css = read('resources/css/pm-resume-assistant.css');
test('full preview and exports use live draft state, not saved-profile links',()=>{
    assert.match(page,/exportResumeDraft\(data,cv,format,template.id,layoutControl.value\)/);
    assert.match(page,/committedPreviewCv=useMemo\(\(\)=>visibleResumeDocument\(cv,template\),\[cv,template\]\)/);
    assert.match(page,/<ResumeDraftPreview data=\{data\} document=\{committedPreviewCv\}/);
    assert.match(page,/resumePlainText\(data,committedPreviewCv,template\)/);
    assert.doesNotMatch(page,/\/settings\/profile\/resume\/export\?format=/);
    assert.match(client,/JSON.stringify\(\{ name, email, role, location, summary, document: cv, format, template_id: templateId, layout \}\)/);
    assert.match(client,/response.status === 429/);
    assert.match(client,/X-CSRF-TOKEN/);
    assert.match(server,/\$data\['document'\], \$data\['format'\]/);
});
test('Word output is a real DOCX and shares the section order with the printable export',()=>{
    const word=read('app/Domain/Identity/Services/ResumeWordDocument.php');
    const print=read('resources/views/profile/resume-export.blade.php');
    assert.match(exporter,/application\/vnd.openxmlformats-officedocument.wordprocessingml.document/);
    assert.match(exporter,/ZipArchive::CREATE \| ZipArchive::OVERWRITE/);
    assert.match(exporter,/finally \{/);
    assert.match(word,/word\/document.xml/);
    assert.match(word,/ResumeExport::SECTIONS/);
    assert.match(print,/ResumeExport::SECTIONS/);
    assert.match(word,/ENT_XML1/);
    assert.match(print,/contact-separator/);
    assert.doesNotMatch(print,/\$member->/);
});
test('editor footer owns actions and aligns them to the right',()=>{
    const editor=page.split('<div className="pm-resume-builder-card pm-resume-editor">')[1].split('<aside')[0];
    const aside=page.match(/<aside\b[^>]*className="pm-resume-builder-aside\b[^"]*"[^>]*>([\s\S]*?)<\/aside>/)?.[1] ?? '';
    assert.ok(aside,'expected the dedicated résumé preview rail');
    assert.match(editor,/pm-resume-editor-footer/);
    assert.match(editor,/>Save Draft</);assert.match(editor,/Submit profile/);
    assert.doesNotMatch(aside,/Save draft|Submit profile/);
    assert.match(css,/\.pm-resume-editor-footer \.pm-resume-builder-actions \{[^}]*justify-content: flex-end/);
    assert.doesNotMatch(aside,/ResumeQuality/);assert.match(aside,/ResumeDraftPreview/);
    assert.doesNotMatch(page, /ResumeQualityDetails/);
});
test('sticky rail follows the page and clears measured profile tabs without a nested scroll container',()=>{
    assert.match(read('resources/js/components/profile/ProfileSectionJump.tsx'),/panel.getBoundingClientRect\(\).height/);
    assert.match(css,/--pm-resume-rail-top: var\(--pm-profile-editor-offset\)/);
    assert.doesNotMatch(page,/bindResumeRail|pm-resume-grid-space|builderRef/);
    assert.match(css,/\.pm-resume-builder-aside \{\s*position: sticky;[^}]*grid-auto-rows: max-content/);
    assert.doesNotMatch(css,/\.pm-resume-builder-aside \{[^}]*overflow-y: auto/);
    assert.match(css,/@container pm-resume-builder \(max-width: 52rem\) \{\s*\.pm-resume-builder-aside \{ position: static/);
    assert.doesNotMatch(css,/pm-resume-aside-content/);
});

test('stacked résumé rail shows the live preview before preview actions at the shared breakpoint',()=>{
    const aside=page.match(/<aside\b[^>]*className="pm-resume-builder-aside\b[^"]*"[^>]*>([\s\S]*?)<\/aside>/)?.[1] ?? '';
    assert.ok(aside,'expected the dedicated résumé preview rail');
    // The document starts right under its own toolbar, with no second heading above it.
    assert.doesNotMatch(aside, /career-live-heading/);
    assert.match(aside, /<ResumeDraftPreview[\s\S]*navigateStage\('preview'\)/);
    assert.doesNotMatch(aside, /save\('(?:submit|draft)'\)/);
    assert.match(css,/@container pm-resume-builder \(max-width: 52rem\) \{\s*\.pm-resume-builder-aside \{ position: static[^}]*\}\s*\/\*[^*]*\*\/\s*\.pm-resume-builder-aside > \.pm-resume-preview-card \{ order: -1; \}\s*\}/);
    assert.equal([...css.matchAll(/\.pm-resume-builder-aside > \.pm-resume-preview-card\s*\{/g)].length,1);
});
