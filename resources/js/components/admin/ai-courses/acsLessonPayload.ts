import type { AcsLessonContent } from '@/types/ai-courses';
import { acsKnowledgeCheckForm, acsKnowledgeCheckPayload } from './acsKnowledgeChecks';

/** The parts of a lesson that can be edited where they are read. */
export type AcsSectionChange = Partial<Pick<AcsLessonContent, 'blocks' | 'readingHeading' | 'takeaways' | 'example' | 'whenToApply'>>;

/** The saved lesson with one part changed, in the body the lesson content endpoint expects. */
export function acsSectionPayload(saved: AcsLessonContent, change: AcsSectionChange) {
    const content = { ...saved, ...change };
    return {
        blocks: content.blocks.map(({ title, text }) => ({ title: title.trim(), text: text.trim() })),
        reading_heading: content.readingHeading?.trim() ?? '',
        takeaways: content.takeaways.join('\n'),
        example: content.example?.trim() ?? '',
        when_to_apply: content.whenToApply?.trim() ?? '',
        prompt: content.prompt,
        front: content.cue.front,
        back: content.cue.back,
        q: content.quiz.q,
        a: content.quiz.options[0],
        b: content.quiz.options[1],
        c: content.quiz.options[2],
        correct: content.quiz.correct,
        why: content.quiz.why,
        knowledge_checks: content.knowledgeChecks.map((check) => acsKnowledgeCheckPayload(acsKnowledgeCheckForm(check))),
        glossary: content.glossary.map(({ term, meaning }) => ({ term, meaning })),
        scenario: content.scenario && { question: content.scenario.question, answer: content.scenario.answer },
        faq: content.faq.map(({ question, answer }) => ({ question, answer })),
    };
}
