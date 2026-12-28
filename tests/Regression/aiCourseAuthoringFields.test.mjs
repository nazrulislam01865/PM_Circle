import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { jobProgress } from '../../resources/js/components/admin/ai-courses/acsJobProgress.ts';

const read = (file) => readFileSync(new URL(`../../resources/js/${file}`, import.meta.url), 'utf8');
const job = (progress, extra = {}) => ({ status: 'running', step: 'lessons', lessonId: null, progress: { elapsed: 0, current: null, ...progress }, ...extra });

test('progress counts finished lessons and never claims an unfinished step', () => {
    assert.equal(jobProgress(job({ done: 0, total: 4 }, { status: 'queued' }), 500).percent, 0);
    assert.equal(jobProgress(job({ done: 2, total: 4 })).percent, 50);
    const long = jobProgress(job({ done: 2, total: 4, elapsed: 9999, current: 'Scope' }));
    assert.ok(long.percent > 50 && long.percent < 75, String(long.percent));
    assert.match(long.detail, /2 of 4 lessons done · Now writing: Scope/);
    assert.equal(jobProgress(job({ done: 4, total: 4 })).percent, 97);
    assert.ok(jobProgress(job({ done: 0, total: 1, elapsed: 9999 }, { step: 'outline' })).percent < 100);
});

test('tags and an opt-in cover are part of Create Course', () => {
    const create = read('pages/admin/ai-courses/Create.tsx');
    assert.match(create, /label="Suggested tags \(optional\)"/);
    assert.match(create, /cover_auto: false/);
    assert.match(create, /Generate a cover image automatically/);
    assert.match(read('components/admin/ai-courses/workspace/CourseCoverPanel.tsx'), /Describe the cover you want/);
});

test('references are links on every learner page', () => {
    for (const file of ['pages/learning/Lesson.tsx', 'components/learning/CourseDetail.tsx', 'components/learning/PublicCourseDetail.tsx'])
        assert.match(read(file), /<LinkedReferences text=/, file);
    assert.match(read('components/learning/LinkedReferences.tsx'), /rel="noopener noreferrer nofollow"/);
});

test('cover prompt, auto generate and regenerate are offered once the lesson plan is ready', () => {
    const panel = read('components/admin/ai-courses/workspace/CourseCoverPanel.tsx');
    for (const label of ['Auto generate', 'Generate from prompt', 'Auto regenerate', 'Regenerate from prompt']) assert.ok(panel.includes(label), label);
    // Shown but disabled with a reason when it cannot be used yet, never silently missing.
    assert.match(panel, /disabled=\{busy \|\| !action\}/);
    const workspace = read('pages/admin/ai-courses/Workspace.tsx');
    assert.match(workspace, /draft\.progress\.maxStep >= 3 && \(\s*<CourseCoverPanel/);
    assert.ok(workspace.indexOf('<Panel {...props} />') < workspace.indexOf('<CourseCoverPanel'), 'below the step content');
});
