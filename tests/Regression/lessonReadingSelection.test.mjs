import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const reading = read('resources/js/components/learning/LessonReading.tsx');
const css = read('resources/css/pm-course-workspace.css');
test('selection actions are anchored to a range and preserve selected text', () => {
    assert.match(reading, /range.getClientRects\(\)/);
    assert.match(reading, /createPortal\(<div ref=\{toolbarRef\}/);
    assert.match(reading, /onPointerDown=\{event=>event.preventDefault\(\)\}/);
    assert.match(reading, /Array.from\(readingRangeText\(prefix,mediaRef.current\)\).length/);
    assert.match(reading, /window.visualViewport/);
    assert.match(css, /\.pm-lesson-selection-toolbar\s*\{\s*position: fixed/);
});
test('note editor reuses the shared dialog, retains the quote and only closes after save succeeds', () => {
    const dialogClasses = reading.match(/<DialogContent className="([^"]+)"/)?.[1].split(/\s+/) ?? [];
    assert.ok(dialogClasses.includes('pm-guide-public-shell'));
    assert.ok(dialogClasses.includes('pm-lesson-reading-note-dialog'));
    assert.match(reading, /<DialogTitle>Reading note<\/DialogTitle>/);
    assert.match(reading, /\{selection\?\.quote\}/);
    assert.match(reading, /onAnnotation\?\.\(\{kind,\.\.\.selection,body:kind==='note'\?note.trim\(\):null\},dismiss\)/);
    assert.match(reading, /attempted&&error&&<p id="reading-note-error" role="alert"/);
    assert.match(css, /\.pm-lesson-reading-note-quote\s*\{[^}]*background: var\(--pm-guide-amber-bg\)/s);
});
