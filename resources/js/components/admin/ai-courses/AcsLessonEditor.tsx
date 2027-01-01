import { LessonFormatField } from '@/components/admin/learning/LessonFormatField';
import { useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import type {
    AcsFormOptions,
    AcsGlossaryTerm,
    AcsLesson,
    AcsQuestionAnswer,
} from '@/types/ai-courses';
import { AcsRichText,
    AcsFields,
    AcsFieldset,
    AcsForm,
    AcsInput,
    AcsTextarea,
} from './AcsField';
import {
    AcsFieldError,
    AcsKnowledgeCheckFields,
    AcsPairRows,
} from './AcsLessonExtras';
import { AcsActions, AcsButton } from './AcsPrimitives';
import {
    acsKnowledgeCheckForm,
    acsKnowledgeCheckPayload,
    acsNewKnowledgeCheck,
    acsQuestionChoices,
    type AcsKnowledgeCheckForm,
} from './acsKnowledgeChecks';
import { useAcsToast } from './AcsToast';
import { acsUrl } from './routes';

/** Round 2 limits from the contract. */
const maxChecks = 10;
const maxGlossary = 20;
const maxFaq = 10;

const invalidMessage =
    'Save a learning outcome and complete the lesson with three distinct quiz options.';

/** Inline warning shown before an edit that would reset a review or approval. */
export function AcsApprovalWarning({ children }: { children: string }) {
    return (
        <p className="pm-acs-state pm-acs-state--warning" role="note">
            {children}
        </p>
    );
}

/**
 * "Edit reading, practice & quiz" form for one lesson, with the round 2 sections:
 * knowledge checks, glossary, practice scenario and FAQ. Client checks mirror the prototype;
 * the server repeats them. The payload is the flat body in the contract changes.
 */
export function AcsLessonEditor({
    draftId,
    lesson,
    options,
    resetWarning,
    initiallyOpen = false,
}: {
    draftId: number;
    lesson: AcsLesson;
    options?: AcsFormOptions;
    resetWarning?: string | null;
    initiallyOpen?: boolean;
}) {
    const choices = acsQuestionChoices(options);
    const toast = useAcsToast();
    const content = lesson.content;
    const blocks = content?.blocks.length
        ? content.blocks
        : [{ title: '', text: '' }];
    const form = useForm({
        blocks: blocks.map((block) => ({
            title: block.title,
            text: block.text,
        })),
        reading_heading: content?.readingHeading ?? '',
        takeaways: content?.takeaways.join('\n') ?? '',
        example: content?.example ?? '',
        when_to_apply: content?.whenToApply ?? '',
        prompt: content?.prompt ?? '',
        front: content?.cue.front ?? '',
        back: content?.cue.back ?? '',
        q: content?.quiz.q ?? '',
        a: content?.quiz.options[0] ?? '',
        b: content?.quiz.options[1] ?? '',
        c: content?.quiz.options[2] ?? '',
        correct: String(content?.quiz.correct ?? 0),
        why: content?.quiz.why ?? '',
        knowledge_checks: (content?.knowledgeChecks ?? []).map(
            acsKnowledgeCheckForm,
        ) as AcsKnowledgeCheckForm[],
        glossary: (content?.glossary ?? []).map(({ term, meaning }) => ({
            term,
            meaning,
        })) as AcsGlossaryTerm[],
        scenario_question: content?.scenario?.question ?? '',
        scenario_answer: content?.scenario?.answer ?? '',
        faq: (content?.faq ?? []).map(({ question, answer }) => ({
            question,
            answer,
        })) as AcsQuestionAnswer[],
    });
    const [uploading, setUploading] = useState(false);
    const fieldError = (key: string) =>
        (form.errors as Record<string, string | undefined>)[key];
    const set =
        (
            key:
                | 'reading_heading'
                | 'takeaways'
                | 'example'
                | 'when_to_apply'
                | 'prompt'
                | 'front'
                | 'back'
                | 'q'
                | 'a'
                | 'b'
                | 'c'
                | 'correct'
                | 'why'
                | 'scenario_question'
                | 'scenario_answer',
        ) =>
        (event: { target: { value: string } }) =>
            form.setData(key, event.target.value);
    const setBlock = (index: number, key: 'title' | 'text', value: string) =>
        form.setData(
            'blocks',
            form.data.blocks.map((block, j) =>
                j === index ? { ...block, [key]: value } : block,
            ),
        );

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const d = form.data;
        const trim = (value: string) => value.trim();
        const takeaways = d.takeaways.split(/\r?\n/).map(trim).filter(Boolean);
        const options = [trim(d.a), trim(d.b), trim(d.c)] as [
            string,
            string,
            string,
        ];
        const correct = Number(d.correct);
        const required = [
            d.prompt,
            d.front,
            d.back,
            d.q,
            d.a,
            d.b,
            d.c,
            d.why,
        ].map(trim);
        const nextBlocks = d.blocks.map((block) => ({
            title: trim(block.title),
            text: trim(block.text),
        }));
        if (
            !lesson.outcome ||
            !takeaways.length ||
            required.some((value) => !value) ||
            nextBlocks.some((block) => !block.title || !block.text) ||
            ![0, 1, 2].includes(correct) ||
            new Set(options.map((option) => option.toLowerCase())).size < 3
        ) {
            toast(invalidMessage, 'error');
            return;
        }
        if (!trim(d.scenario_question) !== !trim(d.scenario_answer)) {
            toast(
                'Enter both the practice scenario question and its model answer, or leave both empty.',
                'error',
            );
            return;
        }
        // Body agreed in the contract: flat fields, takeaways newline separated.
        const payload = {
            blocks: nextBlocks,
            reading_heading: trim(d.reading_heading),
            takeaways: takeaways.join('\n'),
            example: trim(d.example),
            when_to_apply: trim(d.when_to_apply),
            prompt: trim(d.prompt),
            front: trim(d.front),
            back: trim(d.back),
            q: trim(d.q),
            a: options[0],
            b: options[1],
            c: options[2],
            correct,
            why: trim(d.why),
            knowledge_checks: d.knowledge_checks.map(acsKnowledgeCheckPayload),
            glossary: d.glossary
                .map((row) => ({
                    term: trim(row.term),
                    meaning: trim(row.meaning),
                }))
                .filter((row) => row.term || row.meaning),
            // Both or neither: an empty scenario is sent as null.
            scenario:
                trim(d.scenario_question) || trim(d.scenario_answer)
                    ? {
                          question: trim(d.scenario_question),
                          answer: trim(d.scenario_answer),
                      }
                    : null,
            faq: d.faq
                .map((row) => ({
                    question: trim(row.question),
                    answer: trim(row.answer),
                }))
                .filter((row) => row.question || row.answer),
        };
        form.transform(() => payload);
        form.put(acsUrl.lessonContent(draftId, lesson.id), {
            preserveScroll: true,
            preserveState: true,
        });
    }

    return (
        <details className="pm-acs-editor" open={initiallyOpen || undefined}>
            <summary>
                Edit reading, practice, quiz &amp; knowledge checks
            </summary>
            <AcsForm onSubmit={submit}>
                {resetWarning && (
                    <AcsApprovalWarning>{resetWarning}</AcsApprovalWarning>
                )}
                <AcsInput
                    label="Reading heading (optional)"
                    name="readingHeading"
                    maxLength={200}
                    value={form.data.reading_heading}
                    onChange={set('reading_heading')}
                />
                {form.data.blocks.map((block, index) => (
                    <fieldset key={index}>
                        <legend>Reading block {index + 1}</legend>
                        <AcsInput
                            label="Heading"
                            name={`heading${index}`}
                            maxLength={100}
                            required
                            value={block.title}
                            onChange={(event) =>
                                setBlock(index, 'title', event.target.value)
                            }
                        />
                        <LessonFormatField
                            label="Reading text"
                            value={block.text}
                            rows={6}
                            maxLength={6000}
                            uploadUrl={`/admin/learning/ai-courses/${draftId}/media`}
                            error={fieldError(`blocks.${index}.text`)}
                            onUploadBusyChange={(_, busy) => setUploading(busy)}
                            onChange={(next) => setBlock(index, 'text', next)}
                        />
                    </fieldset>
                ))}
                <AcsTextarea
                    label="Key takeaways (one per line)"
                    name="takeaways"
                    maxLength={6000}
                    required
                    value={form.data.takeaways}
                    onChange={set('takeaways')}
                />
                <AcsRichText
                    label="Worked example (optional)"
                    name="example"
                    maxLength={2600}
                    value={form.data.example}
                    onChange={set('example')}
                />
                <AcsRichText
                    label="When to apply (optional)"
                    name="whenToApply"
                    maxLength={1600}
                    value={form.data.when_to_apply}
                    onChange={set('when_to_apply')}
                />
                <AcsRichText
                    label="Practice prompt"
                    name="prompt"
                    maxLength={1600}
                    required
                    value={form.data.prompt}
                    onChange={set('prompt')}
                />
                <AcsFields>
                    <AcsInput
                        label="Cue card question"
                        name="front"
                        maxLength={240}
                        required
                        value={form.data.front}
                        onChange={set('front')}
                    />
                    <AcsInput
                        label="Cue card answer"
                        name="back"
                        maxLength={400}
                        required
                        value={form.data.back}
                        onChange={set('back')}
                    />
                </AcsFields>
                <AcsInput
                    label="Quiz question"
                    name="q"
                    maxLength={350}
                    required
                    value={form.data.q}
                    onChange={set('q')}
                />
                <AcsInput
                    label="Option 1"
                    name="a"
                    maxLength={300}
                    required
                    value={form.data.a}
                    onChange={set('a')}
                />
                <AcsInput
                    label="Option 2"
                    name="b"
                    maxLength={300}
                    required
                    value={form.data.b}
                    onChange={set('b')}
                />
                <AcsInput
                    label="Option 3"
                    name="c"
                    maxLength={300}
                    required
                    value={form.data.c}
                    onChange={set('c')}
                />
                <label>
                    Correct option
                    <select
                        name="correct"
                        value={form.data.correct}
                        onChange={set('correct')}
                    >
                        {[0, 1, 2].map((index) => (
                            <option key={index} value={index}>
                                {index + 1}
                            </option>
                        ))}
                    </select>
                </label>
                <AcsRichText
                    label="Answer explanation"
                    name="why"
                    maxLength={900}
                    required
                    value={form.data.why}
                    onChange={set('why')}
                />
                <AcsFieldset legend="Knowledge checks">
                    <p className="pm-acs-small">
                        AI drafts choose the question type and difficulty from
                        the course settings. Edit anything before review.
                    </p>
                    {form.data.knowledge_checks.map((check, index) => (
                        <AcsKnowledgeCheckFields
                            key={index}
                            index={index}
                            value={check}
                            kinds={choices.kinds}
                            difficulties={choices.difficulties}
                            types={choices.types}
                            error={fieldError}
                            onChange={(next) =>
                                form.setData(
                                    'knowledge_checks',
                                    form.data.knowledge_checks.map((item, j) =>
                                        j === index ? next : item,
                                    ),
                                )
                            }
                            onRemove={() =>
                                form.setData(
                                    'knowledge_checks',
                                    form.data.knowledge_checks.filter(
                                        (_, j) => j !== index,
                                    ),
                                )
                            }
                        />
                    ))}
                    <AcsFieldError message={fieldError('knowledge_checks')} />
                    <AcsActions>
                        <AcsButton
                            disabled={
                                form.data.knowledge_checks.length >= maxChecks
                            }
                            onClick={() =>
                                form.setData('knowledge_checks', [
                                    ...form.data.knowledge_checks,
                                    acsNewKnowledgeCheck(choices.types),
                                ])
                            }
                        >
                            Add knowledge check
                        </AcsButton>
                    </AcsActions>
                </AcsFieldset>
                <AcsPairRows
                    legend="Glossary"
                    rowLegend="Term"
                    rows={form.data.glossary}
                    fields={[
                        ['term', 'Term', 120],
                        ['meaning', 'Meaning', 1000],
                    ]}
                    errorKey="glossary"
                    max={maxGlossary}
                    addLabel="Add glossary term"
                    removeLabel="Remove term"
                    empty={{ term: '', meaning: '' }}
                    error={fieldError}
                    onChange={(rows) => form.setData('glossary', rows)}
                />
                <AcsFieldset legend="Practice scenario">
                    <AcsRichText
                        label="Scenario question"
                        name="scenarioQuestion"
                        maxLength={2000}
                        value={form.data.scenario_question}
                        onChange={set('scenario_question')}
                    />
                    <AcsFieldError message={fieldError('scenario.question')} />
                    <AcsRichText
                        label="Model answer"
                        name="scenarioAnswer"
                        maxLength={4000}
                        value={form.data.scenario_answer}
                        onChange={set('scenario_answer')}
                    />
                    <AcsFieldError
                        message={
                            fieldError('scenario.answer') ??
                            fieldError('scenario')
                        }
                    />
                </AcsFieldset>
                <AcsPairRows
                    legend="FAQ"
                    rowLegend="Question"
                    rows={form.data.faq}
                    fields={[
                        ['question', 'Question', 500],
                        ['answer', 'Answer', 2000],
                    ]}
                    errorKey="faq"
                    max={maxFaq}
                    addLabel="Add FAQ"
                    removeLabel="Remove FAQ"
                    empty={{ question: '', answer: '' }}
                    error={fieldError}
                    onChange={(rows) => form.setData('faq', rows)}
                />
                <AcsActions>
                    <AcsButton
                        type="submit"
                        variant="primary"
                        disabled={form.processing || uploading}
                    >
                        Save lesson content
                    </AcsButton>
                </AcsActions>
            </AcsForm>
        </details>
    );
}
