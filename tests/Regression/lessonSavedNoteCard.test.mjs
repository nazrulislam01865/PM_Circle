import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/learning/Lesson.tsx');
const notes = read('resources/js/components/learning/LessonCommunityPanels.tsx').split('export function LessonNotes(')[1];
test('saved text has its own card before annotations, with existing edit and remove controls', () => {
    assert.match(notes, /\{hasSavedNote&&<section[^>]*>.*Saved lesson note/s);
    assert.match(notes, /<p className="pm-course-lesson-copy pm-course-all-note-copy">\{savedNote\}<\/p>/);
    assert.ok(notes.indexOf('{savedNote}</p>') < notes.indexOf("(['reading','discussion']"));
    assert.match(notes, /setEditingNote\(true\);\}\}>Edit note/);
    assert.match(notes, /save\('',\(\)=>setEditingNote\(false\)\)\}>Remove/);
});
test('editor only saves nonblank changes and closes after a successful save', () => {
    assert.match(notes, /const showEditor=!hasSavedNote\|\|editingNote\|\|dirty/);
    assert.match(notes, /const canSave=Boolean\(note.trim\(\)\)&&dirty/);
    assert.match(notes, /save\(note.trim\(\),\(\)=>setEditingNote\(false\)\)/);
    assert.match(notes, /setNote\(savedNote\);setEditingNote\(false\)/);
    assert.match(page, /perform<\{message:string\}>\('notes',\{notes:value\},\(\)=>\{setNote\(value\);setSavedNote\(value\);setMessage\(value\?'Notes saved\.':'Note removed\.'\);done\(\);\},'notes'\)/);
});
test('course-wide drawer includes the saved lesson text and note count stays in sync', () => {
    assert.match(page, /group.note.trim\(\)&&<article className="pm-lesson-note-item">/);
    assert.match(page, /count:annotations.length\+\(savedNote.trim\(\)\?1:0\)/);
    assert.match(page, /perform<\{lessons:CourseNoteGroup\[\]\}>\('all-notes'/);
    assert.match(page, /if\(note.trim\(\)!==savedNote.trim\(\)\)/);
});
