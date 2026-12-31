import type { AcsLessonContent } from '@/types/ai-courses';
import { acsSectionPayload } from './acsLessonPayload';

export type AcsLessonBody = ReturnType<typeof acsSectionPayload>;
export type AcsAiKind = 'block' | 'text' | 'reading_heading' | 'takeaways' | 'example' | 'when_to_apply' | 'quiz' | 'practice' | 'check' | 'glossary' | 'faq';

/** One part of a lesson AI can change by itself. `value` has the shape of the lesson content body. */
export interface AcsAiPart {
    key: string;
    kind: AcsAiKind;
    label: string;
    group: 'reading' | 'questions';
    value: unknown;
}

export interface AcsAiAnswer {
    changed: boolean;
    value: unknown;
    note: string;
    /** Pictures the new text no longer has. */
    removed: number;
}

/** Everything in a lesson that has text, in reading order. */
export function acsAiParts(content: AcsLessonContent): AcsAiPart[] {
    const body = acsSectionPayload(content, {});
    const { q, a, b, c, correct, why, prompt, front, back, scenario } = body;
    const part = (key: string, kind: AcsAiKind, label: string, group: AcsAiPart['group'], value: unknown, filled: boolean) =>
        filled ? [{ key, kind, label, group, value }] : [];
    return [
        ...part('reading_heading', 'reading_heading', 'Reading heading', 'reading', body.reading_heading, body.reading_heading !== ''),
        ...body.blocks.flatMap((block, index) => part(`block-${index}`, 'block', block.title || `Section ${index + 1}`, 'reading', block, block.text !== '')),
        ...part('takeaways', 'takeaways', 'Key takeaways', 'reading', body.takeaways, body.takeaways.trim() !== ''),
        ...part('example', 'example', 'Example', 'reading', body.example, body.example !== ''),
        ...part('when_to_apply', 'when_to_apply', 'When to apply', 'reading', body.when_to_apply, body.when_to_apply !== ''),
        ...part('quiz', 'quiz', 'Quiz question', 'questions', { q, a, b, c, correct, why }, !!q?.trim()),
        ...part('practice', 'practice', 'Practice and cue card', 'questions', { prompt, front, back, scenario }, !!prompt?.trim()),
        ...body.knowledge_checks.flatMap((check, index) => part(`check-${index}`, 'check', `Knowledge check ${index + 1}`, 'questions', check, check.prompt !== '')),
        ...part('glossary', 'glossary', 'Glossary', 'questions', body.glossary, body.glossary.length > 0),
        ...part('faq', 'faq', 'FAQ', 'questions', body.faq, body.faq.length > 0),
    ];
}

/** The saved lesson with the chosen AI versions in place, ready for the ordinary save. */
export function acsAiBody(content: AcsLessonContent, changes: { key: string; value: unknown }[]): AcsLessonBody {
    const body: Record<string, unknown> = { ...acsSectionPayload(content, {}) };
    const lists: Record<string, string> = { block: 'blocks', check: 'knowledge_checks' };
    for (const { key, value } of changes) {
        const [name, index] = key.split('-');
        if (index !== undefined) body[lists[name]] = (body[lists[name]] as unknown[]).map((item, at) => (at === Number(index) ? value : item));
        else if (name === 'quiz' || name === 'practice') Object.assign(body, value);
        else body[name] = value;
    }
    return body as AcsLessonBody;
}

/** Asks for one changed part. Nothing is saved by this request. */
export async function acsAskAi(url: string, body: { instruction: string; kind: AcsAiKind; value: unknown; reading?: string }): Promise<AcsAiAnswer> {
    const response = await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
            'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '',
        },
        body: JSON.stringify(body),
    }).catch(() => null);
    if (!response) throw new Error('No connection. Check your internet and try again.');
    const data = await response.json().catch(() => null);
    if (response.ok && typeof data?.changed === 'boolean') return data as AcsAiAnswer;
    if (response.status === 419) throw new Error('Your session expired. Reload the page and try again.');
    if (response.status === 403) throw new Error('You do not have permission to edit this with AI.');
    if (response.status === 429) throw new Error('Too many AI requests at once. Wait a minute and try again.');
    throw new Error(response.status < 500 || response.status === 503 ? data?.message ?? 'AI could not make this change. Try again.' : 'AI could not make this change. Try again.');
}

export const acsReadingIdeas = ['Make it shorter', 'Use simpler words', 'Add a practical example', 'Fix spelling and grammar'];
export const acsQuestionIdeas = ['Make it harder', 'Make it easier', 'Explain the answer more clearly', 'Fix spelling and grammar'];

/** Adds a suggestion to what was typed, once. */
export const acsAddIdea = (text: string, idea: string) =>
    text.includes(idea) ? text : text.trim() ? `${text.trim().replace(/[.]$/, '')}. ${idea}` : idea;

/** Course library text as its "## " sections, so a long text can be changed one section at a time. */
export function acsTextSections(text: string): { title: string; from: number; to: number }[] {
    const starts = [...text.matchAll(/^##[ \t]+(?!#)(.+)$/gm)];
    return starts.map((match, index) => ({ title: match[1].trim(), from: match.index, to: starts[index + 1]?.index ?? text.length }));
}
