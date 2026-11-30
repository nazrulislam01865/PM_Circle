import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');
const panels = read('resources/js/components/learning/LessonCommunityPanels.tsx');
const page = read('resources/js/pages/learning/Lesson.tsx');
const css = read('resources/css/pm-course-workspace.css');
test('discussion preserves threaded replies and owner-safe contribution statuses', () => {
    assert.match(panels, /childrenByParent\.get\(item\.id\)/);
    assert.match(panels, /item\.status==='approved'&&<div/);
    assert.match(panels, /item\.own&&<ContributionMessage/);
    assert.match(panels, /post\(body\.trim\(\),null,\(\)=>setBody\(''\)\)/);
    assert.match(panels, /post\(text,id,\(\)=>setReply\(null\)\)/);
});
test('notes distinguish reading and discussion, and save additions to the existing annotation', () => {
    for (const label of ['Go to passage','Go to discussion','Add note','Edit note','Reading notes & highlights','Saved discussion']) assert.ok(panels.includes(label));
    assert.match(panels, /<DialogContent className="pm-guide-public-shell pm-lesson-reading-note-dialog"/);
    assert.match(panels, /edit\(body\.trim\(\),\(\)=>setEditing\(false\)\)/);
    assert.match(page, /perform<\{annotations:Annotation\[\]\}>\('edit-note',\{id,body\}/);
    assert.match(page, /This passage is no longer available/);
});
test('tab-specific panel styling uses centralized tokens and keeps compact controls', () => {
    assert.match(css, /\.pm-lesson-community-panel \.pm-course-workspace-actions > \.pm-guide-button \{ flex: 0 1 auto; \}/);
    assert.match(css, /\.pm-lesson-notes-panel \.pm-lesson-note-item \{[^}]*var\(--pm-guide-line\)[^}]*var\(--radius-control\)/s);
    assert.match(css, /\.pm-lesson-notes-panel \.pm-lesson-note-item \.pm-lesson-reading-note-quote \{[^}]*var\(--pm-guide-amber-bg\)/s);
    assert.match(page, /activeTab==='discussion'\|\|activeTab==='notes'/);
});
