import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/account/ResumeAssistant.tsx');
const preview = read('resources/js/components/profile/ResumeDraftPreview.tsx');
const css = read('resources/css/pm-resume-assistant.css');
const panel = page.split('aria-labelledby="resume-import-title"')[1].split('</section>')[0];
test('group progress and local quality remain distinct', () => {
    assert.match(page, /<progress aria-label="Completed resume groups" max=\{resumeBuilderGroups.length\} value=\{completed.length\}/);
    assert.doesNotMatch(page + preview, /ResumeQualityDetails|All ten template completeness checks are satisfied|How the score is calculated/);
    assert.match(page, /not an AI or ATS score/);
});
test('import panel prioritizes real uploads and keeps accessible secondary actions', () => {
    assert.match(panel, /PDF or DOCX · Up to 5 MB/);
    assert.match(panel, /pm-resume-dropzone[\s\S]*?aria-describedby="resume-import-formats"[^>]*onClick=\{\(\)=>input.current\?\.click\(\)\}/);
    assert.match(panel, /<\/button>\s*<small className="pm-resume-upload-hint" id="resume-import-formats">PDF or DOCX · Up to 5 MB/);
    assert.match(panel, /onDrop=\{event=>\{event.preventDefault\(\);setDragging\(false\);selectFile\(event.dataTransfer.files\);\}\}/);
    assert.match(css, /\.pm-resume-upload-hint \{[^}]*var\(--pm-guide-text-file-hint\)/);
    assert.match(read('resources/css/pm-design-tokens.css'), /--pm-guide-text-file-hint: \.75rem/);
    assert.match(panel, /className="pm-button pm-button-outline"[^>]*>[\s\S]*?Use sample CV/);
    assert.match(panel, /sample\?'Return to my résumé':'Enter manually'/);
    assert.doesNotMatch(panel, /Sample CV data is fictional|Use a sample CV to test/);
    assert.match(css, /\.pm-resume-import-actions > :is\(\.pm-button,\.pm-resume-suggest\) \{ flex: 1 1 100%/);
    assert.doesNotMatch(css, /\.pm-resume-import-actions\s*\{[^}]*dashed/);
});
test('file validation and sample isolation stay intact', () => {
    assert.match(page, /file.size>5\*1024\*1024/);
    assert.match(page, /if \(busy \|\| inFlight.current \|\| !files\?\.length\) return/);
    assert.match(page, /files.length!==1/);
    assert.match(page, /selectFile\(event.currentTarget.files\)/);
    assert.match(panel, /accept=".pdf,.docx" hidden disabled=\{busy\} onChange=\{choose\}/);
    assert.match(panel, /realDraft.current=\{fields:data,document:cv\}/);
    assert.match(panel, /setData\(realDraft.current\?\.fields\?\?profile.fields\)/);
    assert.match(page, /Demo workspace · Fictional sample data/);
    assert.match(page, /if \(inFlight.current \|\| sample\) return/);
    assert.match(panel, /errors.upload.*role="alert"/);
});
