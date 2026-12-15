import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resumeSuggestionContext } from '../../resources/js/components/profile/resumeSuggestionContext.ts';

const read = path => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const draft = () => ({
    headline: 'Project Coordinator', phone: 'PRIVATE-PHONE', portfolio: 'PRIVATE-PORTFOLIO', github: 'PRIVATE-GITHUB', linkedin: 'PRIVATE-LINKEDIN',
    education: [{ title: 'Example University', subtitle: 'Computer Science', courses: 'Data structures', description: 'Student club organizer' }],
    experience: [{ title: 'Example Company', subtitle: 'Coordinator', description: 'Track deliverables', technical: 'Jira', soft: 'Communication' }, { title: 'Other Company', description: 'OTHER-ENTRY' }],
    projects: [{ title: 'Scheduling project', team: 'PRIVATE-TEAM' }], skills: [{ title: 'Tools', description: 'Excel and Jira' }], research: [], achievements: [], interests: [], languages: [], certifications: [],
});

test('summary receives relevant existing evidence, without contact fields or team member details', () => {
    const facts = resumeSuggestionContext({ kind: 'summary' }, 'Project Manager', draft());
    for (const expected of ['Project Manager', 'Excel and Jira', 'Coordinator', 'Track deliverables', 'Computer Science', 'Scheduling project']) assert.ok(facts.includes(expected));
    assert.doesNotMatch(facts, /PRIVATE-/);
    assert.ok(Array.from(facts).length <= 4998);
});
test('entry suggestions use CV-wide evidence while excluding selected field and private fields', () => {
    const facts = resumeSuggestionContext({ kind: 'entry', section: 'experience', index: 0, field: 'description' }, 'Unrelated current role', draft());
    assert.match(facts, /Example Company/); assert.match(facts, /Jira/); assert.match(facts, /Communication/);
    assert.doesNotMatch(facts, /Track deliverables|PRIVATE-/);
    assert.match(facts, /OTHER-ENTRY/); assert.match(facts, /Unrelated current role/); assert.match(facts, /Computer Science/); assert.match(facts, /Scheduling project/);
    const courses = resumeSuggestionContext({ kind: 'entry', section: 'education', index: 0, field: 'courses' }, '', draft());
    assert.match(courses, /Computer Science/); assert.match(courses, /Student club organizer/); assert.doesNotMatch(courses, /Data structures/);
});
test('context is bounded and missing entry is safe', () => {
    const cv = draft(); cv.skills = Array.from({length: 3}, () => ({ description: '😀'.repeat(500) }));
    assert.ok(Array.from(resumeSuggestionContext({kind:'summary'}, 'Role', cv, '', 1500)).length <= 1500);
    const context = resumeSuggestionContext({kind:'entry',section:'experience',index:0,field:'description'}, 'Role', cv, 'Career summary', 1000);
    assert.match(context, /Career summary/); assert.match(context, /Computer Science/); assert.match(context, /Scheduling project/); assert.ok(Array.from(context).length <= 1000);
    assert.equal(resumeSuggestionContext({kind:'entry',section:'experience',index:99,field:'description'},'',cv),'');
});
test('runtime guidance overrides paraphrase-only templates and preserves evidence and list formatting', () => {
    const execution = read('app/Domain/AI/Services/AiExecutionService.php');
    const guidance = read('app/Domain/AI/Services/ResumeWritingGuidance.php');
    assert.match(execution, /\$request->feature_code === 'resume_rewrite' && \$request->subject_type === 'resume_editor_draft'/);
    assert.match(execution, /ResumeWritingGuidance::INSTRUCTIONS/);
    assert.match(guidance, /takes precedence over conflicting rewrite-only instructions/);
    assert.match(guidance, /Do not turn an existing list into one paragraph/);
    assert.match(guidance, /two to four specific, actionable content ideas or questions/);
    assert.match(guidance, /never put unverified ideas in suggested_text/);
});
test('optional evidence is consented, bounded, encrypted, and included in the existing budget admission', () => {
    const request = read('app/Http/Requests/AI/StartAiRequestRequest.php');
    const context = read('app/Domain/AI/Services/AiSubjectContext.php');
    const gateway = read('app/Domain/AI/Services/AiGateway.php');
    assert.match(request, /'subject\.resume_facts'.*'max:1500'/);
    assert.match(context, /\$inputLength = mb_strlen\(\$text\) \+ mb_strlen\(\$facts\) \+ mb_strlen\(\$cvContext\)/);
    assert.match(context, /'related_resume_facts' => \$facts/);
    assert.match(gateway, /estimated_input_chars'\] > \(int\) \$feature->max_input_chars/);
    assert.match(gateway, /ai-resume-draft-v2/); assert.match(gateway, /ai-resume-draft-v3/);
    assert.match(request, /'subject\.resume_context'.*'max:4998'/); assert.match(context, /'whole_resume_context' => \$cvContext/);
    assert.match(gateway, /'payload_encrypted' => Crypt::encryptString/);
    assert.match(gateway, /\$this->budget->reserve\(\$requestId, \$featureCode, \$context/);
});
test('inline display hides CV context, separates coaching ideas and requires renewed consent if context changes', () => {
    const ui = read('resources/js/components/profile/ResumeAiReview.tsx');
    assert.doesNotMatch(ui, /Related facts \(optional\)/);
    assert.match(ui, /consentedContext === consentContext/);
    assert.match(ui, /draftOnly && feature==='resume_rewrite'\?\{\.\.\.\(cvContext.trim\(\)/);
    assert.match(ui, /Ways to strengthen this section/);
    assert.match(ui, /These ideas are not inserted into your résumé/);
    assert.match(ui, /contextChanged \|\| unchanged/);
    assert.match(ui, /onSuggestion\?\.\(suggested\)/);
    assert.match(ui, /requestKey.current !== null/);
});
