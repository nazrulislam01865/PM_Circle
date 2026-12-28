import { LessonFormattedText } from '@/components/learning/LessonFormattedText';
import { selectedLetters } from '@/components/learning/questionAnswerTypes';
import { Fragment } from 'react';
import type {
    AcsKnowledgeCheck,
    AcsLesson,
    AcsOption,
} from '@/types/ai-courses';
import { AcsNotice, AcsTag } from './AcsPrimitives';
import { acsLetters, acsQuestionTypeLabel } from './acsKnowledgeChecks';

/** One knowledge check as a learner sees it, with the answer key marked for reviewers. */
function KnowledgeCheck({
    check,
    types,
}: {
    check: AcsKnowledgeCheck;
    types?: AcsOption[];
}) {
    const type = check.questionType;
    const choice = ['single_choice', 'multiple_choice', 'true_false'].includes(
        type,
    );
    const letters = type === 'true_false' ? (['A', 'B'] as const) : acsLetters;
    const correct = selectedLetters(check.correctOption);
    return (
        <div className="pm-acs-kc">
            <p>
                <AcsTag>
                    {check.kind === 'scenario' ? 'Scenario' : 'Question'}
                </AcsTag>
                <AcsTag tone="ink">{check.difficulty}</AcsTag>
                <AcsTag tone="ink">{acsQuestionTypeLabel(type, types)}</AcsTag>
            </p>
            {check.kind === 'scenario' && check.scenarioText && (
                <p>{check.scenarioText}</p>
            )}
            <h4>{check.prompt}</h4>
            {choice ? (
                <ol type="A">
                    {letters.map((letter) => (
                        <li key={letter}>
                            {type === 'true_false'
                                ? letter === 'A'
                                    ? 'True'
                                    : 'False'
                                : check.options[letter]}
                            {correct.includes(letter) && (
                                <>
                                    {' '}
                                    <b>· Correct</b>
                                </>
                            )}
                            {check.optionExplanations?.[letter] && (
                                <small className="pm-acs-small">
                                    {' '}
                                    {check.optionExplanations[letter]}
                                </small>
                            )}
                        </li>
                    ))}
                </ol>
            ) : (
                <p>
                    <b>
                        {type === 'fill_blank'
                            ? 'Accepted answers:'
                            : type === 'numeric'
                              ? 'Correct answer:'
                              : 'Sample answer:'}
                    </b>{' '}
                    {check.correctOption}
                </p>
            )}
            {check.explanation && <p>{check.explanation}</p>}
        </div>
    );
}

/**
 * Learner-style preview of one lesson: reading, takeaways, practice, cue card, quiz,
 * knowledge checks, glossary, practice scenario and FAQ.
 */
export function AcsLessonPreview({
    lesson,
    questionTypes,
}: {
    lesson: AcsLesson;
    questionTypes?: AcsOption[];
}) {
    const content = lesson.content;
    if (!content) return <AcsNotice>No lesson content yet.</AcsNotice>;
    const checks = content.knowledgeChecks ?? [];
    const glossary = content.glossary ?? [];
    const faq = content.faq ?? [];
    return (
        <div className="pm-acs-preview">
            <p>
                <b>Outcome:</b> {lesson.outcome}
            </p>
            <h3>Reading</h3>
            {content.readingHeading && (
                <p>
                    <b>{content.readingHeading}</b>
                </p>
            )}
            {content.blocks.map((block, index) => (
                <Fragment key={index}>
                    <h4>{block.title}</h4>
                    <LessonFormattedText text={block.text} />
                </Fragment>
            ))}
            <h3>Key takeaways</h3>
            <ul>
                {content.takeaways.map((item, index) => (
                    <li key={index}>{item}</li>
                ))}
            </ul>
            {content.example && (
                <>
                    <h3>Example</h3>
                    <LessonFormattedText text={content.example} />
                </>
            )}
            {content.whenToApply && (
                <>
                    <h3>When to apply</h3>
                    <LessonFormattedText text={content.whenToApply} />
                </>
            )}
            <h3>Practice</h3>
            <LessonFormattedText text={content.prompt} />
            <h3>Cue card</h3>
            <p>{content.cue.front}</p>
            <details>
                <summary>Reveal answer</summary>
                <p>{content.cue.back}</p>
            </details>
            <h3>Lesson quiz</h3>
            <p>{content.quiz.q}</p>
            <ol>
                {content.quiz.options.map((option, index) => (
                    <li key={index}>
                        {option}
                        {index === content.quiz.correct && (
                            <>
                                {' '}
                                <b>· Correct</b>
                            </>
                        )}
                    </li>
                ))}
            </ol>
            <p>{content.quiz.why}</p>
            <h3>Knowledge checks</h3>
            {checks.length ? (
                checks.map((check, index) => (
                    <KnowledgeCheck
                        key={index}
                        check={check}
                        types={questionTypes}
                    />
                ))
            ) : (
                <p>No knowledge checks yet.</p>
            )}
            {glossary.length > 0 && (
                <>
                    <h3>Glossary</h3>
                    <dl className="pm-acs-brief-preview">
                        {glossary.map((item, index) => (
                            <Fragment key={index}>
                                <dt>{item.term}</dt>
                                <dd>{item.meaning}</dd>
                            </Fragment>
                        ))}
                    </dl>
                </>
            )}
            {content.scenario && (
                <>
                    <h3>Practice scenario</h3>
                    <p>{content.scenario.question}</p>
                    <details>
                        <summary>Reveal model answer</summary>
                        <p>{content.scenario.answer}</p>
                    </details>
                </>
            )}
            {faq.length > 0 && (
                <>
                    <h3>FAQ</h3>
                    {faq.map((item, index) => (
                        <details key={index}>
                            <summary>{item.question}</summary>
                            <p>{item.answer}</p>
                        </details>
                    ))}
                </>
            )}
        </div>
    );
}
