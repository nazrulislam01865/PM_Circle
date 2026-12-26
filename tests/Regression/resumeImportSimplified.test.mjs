import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/account/ResumeAssistant.tsx');
const preview = read('resources/js/components/profile/ResumeDraftPreview.tsx');
const css = read('resources/css/pm-resume-assistant.css');
test('import page offers a file, pasted text and the sample, then reviews rows inline', () => {
    assert.match(page, /id=\"career-resume-file\" type=\"file\"/);
    assert.match(page, />Extract fields<\/button>/);
    assert.match(page, />Try the sample<\/button>/);
    assert.match(page, /<ResumeImportReview /);
    assert.match(page, /onDrop=\{event=>\{event.preventDefault\(\);setDragging\(false\);selectFile\(event.dataTransfer.files\);\}\}/);
    assert.match(page, />Enter details manually<\/button>/);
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
