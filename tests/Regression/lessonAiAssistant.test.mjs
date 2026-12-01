import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { workedExampleRanges } from '../../resources/js/components/learning/lessonReadingRanges.ts';
const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const page = read('resources/js/pages/learning/Lesson.tsx');
const assistant = read('resources/js/components/learning/LessonAiAssistant.tsx');
const context = read('app/Domain/AI/Services/LessonAiContext.php');
const gateway = read('app/Domain/AI/Services/AiGateway.php');
const execution = read('app/Domain/AI/Services/AiExecutionService.php');
const css = read('resources/css/pm-course-workspace.css');

test('structured worked example ranges preserve Unicode offsets and only highlight worked examples', () => {
    const sections = [{heading:'Introduction',body:'বাংলা 😀 example.'},{heading:'Worked example — help before reports',body:'First paragraph.\n\nSecond paragraph 😀.'},{heading:'Next section',body:'Plain content.'}];
    const body = sections.map(s => `${s.heading}\n${s.body}`).join('\n\n');
    const chars = Array.from(body);
    const ranges = workedExampleRanges(body,sections);
    assert.equal(ranges.length,1);
    assert.equal(chars.slice(ranges[0].start,ranges[0].end).join(''),`${sections[1].heading}\n${sections[1].body}`);
    assert.equal(chars.slice(0,ranges[0].start).join(''),`${sections[0].heading}\n${sections[0].body}\n\n`);
    assert.equal(chars.slice(ranges[0].end).join(''),`\n\n${sections[2].heading}\n${sections[2].body}`);
    assert.deepEqual(workedExampleRanges(body+' changed',sections),[]);
});
test('legacy explicit example preserves exact text and stops at the next heading', () => {
    const body='Introduction 😀\n\nWorked example\nFirst.\n\nSecond.\n\n## Next\nOther';
    const [range]=workedExampleRanges(body);
    assert.equal(Array.from(body).slice(range.start,range.end).join(''),'Worked example\nFirst.\n\nSecond.');
    assert.equal(Array.from(body).slice(range.start,range.headingEnd).join(''),'Worked example');
    assert.deepEqual(workedExampleRanges('This is a worked example of planning.'),[]);
});
test('multiple worked examples remain independent',()=>{
    const sections=[{heading:'Worked example: 1',body:'A'},{heading:'Other',body:'B'},{heading:'Worked example: 2',body:'C'}];
    const body=sections.map(s=>`${s.heading}\n${s.body}`).join('\n\n');
    assert.deepEqual(workedExampleRanges(body,sections).map(r=>Array.from(body).slice(r.start,r.end).join('')),['Worked example: 1\nA','Worked example: 2\nC']);
});
test('tab appears after Lesson and session is mounted only after the first open',()=>{
    assert.match(page,/label:'Lesson',icon:BookOpen\},\{id:'ai-assistant',label:'AI Assistant',icon:Sparkles\}/);
    assert.match(page,/\(aiOpened\|\|activeTab==='ai-assistant'\)&&<LessonAiAssistant/);
    assert.match(assistant,/hidden=\{!visible\}/);
    assert.match(assistant,/Explain in simple terms/);
    assert.match(assistant,/Explain in simple Bangla/);
    assert.match(assistant,/onReference\(section\)/);
});
test('client submits IDs rather than lesson content; idempotency and bounded status polling are reused',()=>{
    assert.match(assistant,/feature: 'lesson_ai_assistant', subject: \{ course_slug: courseSlug, lesson_key: lessonKey/);
    assert.match(assistant,/client_request_key: operation.key/);
    assert.match(assistant,/accepted_max_credits: session.credits/);
    assert.match(assistant,/retry \?\? \{ key: requestKey\(\)/);
    assert.match(assistant,/\+\+attempts < 60/);
    assert.match(assistant,/abort.abort\(\); clearTimeout\(timer\)/);
});
test('server authorizes enrollment, scopes the conversation and excludes question keys',()=>{
    assert.match(context,/where\('is_published', true\)/);
    assert.match(context,/canReadMember\(\$user, \$course, \$this->plans\)/);
    assert.match(context,/firstWhere\('key', \$key\)/);
    assert.doesNotMatch(context,/correct_option|knowledge_checks|learning_course_lesson_progress/);
    assert.match(gateway,/where\('subject_type', \$context\['subject_type'\]\)->where\('subject_id', \$context\['subject_id'\]\)/);
    assert.match(gateway,/CONVERSATION_BUSY/);
    assert.match(execution,/Mandatory lesson scope/);
    assert.match(execution,/allowsAi\(\$plan, \$request->feature_code/);
});
test('worked example uses centralized background without border or shadow',()=>{
    const rule=css.match(/\.pm-lesson-reading-text \.pm-lesson-worked-example\s*\{([^}]+)\}/)?.[1]??'';
    assert.match(rule,/background: var\(--pm-guide-pale\)/);
    assert.match(rule,/border: 0/);assert.match(rule,/box-shadow: none/);
    assert.match(css,/\.pm-lesson-workspace \.pm-lesson-tabbar\.pm-feed-scope-tabs \{ flex-wrap: wrap; overflow-x: visible/);
});
