import { Formatted } from '@/components/learning/Formatted';
import { LessonFormattedText } from '@/components/learning/LessonFormattedText';
import type { AcsLesson } from '@/types/ai-courses';
import { router } from '@inertiajs/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { acsAddIdea, acsAiBody, acsAiParts, acsAskAi, acsQuestionIdeas, acsReadingIdeas, type AcsAiAnswer, type AcsAiPart } from '../acsAiEdit';
import { AcsCheck, AcsForm, AcsSelect, AcsTextarea } from '../AcsField';
import { AcsActions, AcsButton, AcsSpinner, AcsState } from '../AcsPrimitives';
import { acsUrl } from '../routes';
import { stay } from './types';

type Result = { part: AcsAiPart; answer: AcsAiAnswer };

/** One part as it will read, before or after the change. */
function PartText({ part, value }: { part: AcsAiPart; value: unknown }) {
    if (part.kind === 'block') {
        const block = value as { title: string; text: string };
        return <><h4>{block.title}</h4><LessonFormattedText text={block.text} /></>;
    }
    if (part.kind === 'takeaways') return <ul>{String(value).split('\n').map((line, index) => <li key={index}>{line}</li>)}</ul>;
    if (part.kind === 'quiz') {
        const quiz = value as { q: string; a: string; b: string; c: string; correct: number; why: string };
        return (
            <>
                <p><b>{quiz.q}</b></p>
                <ul>{[quiz.a, quiz.b, quiz.c].map((option, index) => <li key={index}>{option}{index === quiz.correct && <b> (correct)</b>}</li>)}</ul>
                <p>{quiz.why}</p>
            </>
        );
    }
    if (part.kind === 'check') {
        const check = value as { prompt: string; scenario_text?: string; options?: Record<string, string>; correct_option: string; explanation: string };
        const options = Object.entries(check.options ?? {}).filter(([, text]) => text);
        return (
            <>
                {check.scenario_text && <div><Formatted text={check.scenario_text}/></div>}
                <div><b><Formatted text={check.prompt}/></b></div>
                {options.length > 0 && <ul>{options.map(([letter, text]) => <li key={letter}>{letter}. {text}</li>)}</ul>}
                <p><b>Answer:</b> {check.correct_option}</p>
                <div><Formatted text={check.explanation}/></div>
            </>
        );
    }
    if (part.kind === 'practice') {
        const practice = value as { prompt: string; front: string; back: string; scenario: { question: string; answer: string } | null };
        return (
            <>
                <LessonFormattedText text={practice.prompt} />
                <p><b>{practice.front}</b> {practice.back}</p>
                {practice.scenario && <div><b><Formatted text={practice.scenario.question}/></b> <Formatted text={practice.scenario.answer}/></div>}
            </>
        );
    }
    if (part.kind === 'glossary') return <ul>{(value as { term: string; meaning: string }[]).map((row, index) => <li key={index}><b>{row.term}:</b> <Formatted text={row.meaning}/></li>)}</ul>;
    if (part.kind === 'faq') return <ul>{(value as { question: string; answer: string }[]).map((row, index) => <li key={index}><b>{row.question}</b> <Formatted text={row.answer}/></li>)}</ul>;
    return <LessonFormattedText text={String(value)} />;
}

/** Say what should change, read AI's version, then save the parts you want. Nothing is saved before that. */
export function AiEditPanel({ draftId, lesson, start, warning, onClose }: {
    draftId: number;
    lesson: AcsLesson;
    /** The part key, 'reading' or 'questions' the panel opens with. */
    start: string;
    warning?: string | null;
    onClose: () => void;
}) {
    const parts = acsAiParts(lesson.content!);
    const [where, setWhere] = useState(start);
    const [instruction, setInstruction] = useState('');
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
    const [results, setResults] = useState<Result[] | null>(null);
    const [skipped, setSkipped] = useState<string[]>([]);
    const [failed, setFailed] = useState<string[]>([]);
    const [same, setSame] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    // A new number stops the run that came before it.
    const run = useRef(0);
    useEffect(() => () => { run.current += 1; }, []);
    const top = useRef<HTMLDivElement>(null);
    useEffect(() => { if (results) top.current?.scrollIntoView({ block: 'start' }); }, [results]);

    const chosen = parts.filter((part) => where === 'all' || where === part.group || where === part.key);
    const onlyQuestions = chosen.length > 0 && chosen.every((part) => part.group === 'questions');
    const has = (group: string) => parts.some((part) => part.group === group);
    const options = [
        ...(has('reading') ? [{ value: 'reading', label: 'All of the reading' }] : []),
        ...(has('questions') ? [{ value: 'questions', label: 'All questions and practice' }] : []),
        ...(has('reading') && has('questions') ? [{ value: 'all', label: 'The whole lesson' }] : []),
        ...parts.map((part) => ({ value: part.key, label: part.label })),
    ];

    const ask = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!instruction.trim()) return setError('Write what AI should change.');
        if (!chosen.length) return setError('Choose a part that has text.');
        const id = ++run.current;
        const reading = lesson.content!.blocks.map((block) => `${block.title}\n${block.text}`).join('\n\n').slice(0, 12000);
        const found: Result[] = [];
        const problems = new Map<string, string>();
        let note = '';
        let done = 0;
        const queue = [...chosen];
        setError(''); setFailed([]); setSame(''); setResults(null); setSkipped([]);
        setProgress({ done, total: chosen.length });
        const work = async () => {
            for (let part = queue.shift(); part && run.current === id; part = queue.shift()) {
                try {
                    const answer = await acsAskAi(acsUrl.lessonAiEdit(draftId, lesson.id), {
                        instruction: instruction.trim(), kind: part.kind, value: part.value, ...(part.group === 'questions' ? { reading } : {}),
                    });
                    if (answer.changed) found.push({ part, answer });
                    else note = answer.note;
                } catch (reason) {
                    problems.set(part.label, reason instanceof Error ? reason.message : 'AI could not make this change. Try again.');
                }
                done += 1;
                if (run.current === id) setProgress({ done, total: chosen.length });
            }
        };
        await Promise.all([work(), work()]);
        if (run.current !== id) return;
        setProgress(null);
        setFailed(chosen.length > 1 ? [...problems].map(([label, message]) => `${label}: ${message}`) : [...problems.values()]);
        if (found.length) setResults(parts.flatMap((part) => found.filter((item) => item.part.key === part.key)));
        else if (!problems.size) setSame(note || 'AI found nothing to change here.');
    };

    const stop = () => { run.current += 1; setProgress(null); };
    const picked = (results ?? []).filter(({ part }) => !skipped.includes(part.key));
    const save = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const now = new Map(acsAiParts(lesson.content!).map((part) => [part.key, JSON.stringify(part.value)]));
        if (picked.some(({ part }) => now.get(part.key) !== JSON.stringify(part.value))) {
            return setError('This lesson was changed after AI read it. Ask AI again so nothing is lost.');
        }
        router.put(acsUrl.lessonContent(draftId, lesson.id), acsAiBody(lesson.content!, picked.map(({ part, answer }) => ({ key: part.key, value: answer.value }))), {
            ...stay,
            onStart: () => { setSaving(true); setError(''); },
            onSuccess: onClose,
            onError: (errors) => setError(String(Object.values(errors)[0] ?? 'Could not save the change.')),
            onFinish: () => setSaving(false),
        });
    };

    const problems = failed.length > 0 && <AcsState tone="error" role="alert">{failed.join(' ')}</AcsState>;
    if (results) {
        return (
            <AcsForm className="pm-acs-inline-edit pm-acs-ai-edit" onSubmit={save}>
                <div role="status" ref={top} className="pm-acs-ai-result">
                    <b>Check what AI changed</b>
                    <p className="pm-acs-small">You asked: {instruction}. Nothing is saved yet.</p>
                </div>
                {results.map(({ part, answer }) => (
                    <section key={part.key} className={skipped.includes(part.key) ? 'is-skipped' : undefined} aria-label={part.label}>
                        {results.length > 1 && (
                            <AcsCheck checked={!skipped.includes(part.key)} disabled={saving}
                                onChange={() => setSkipped((keys) => keys.includes(part.key) ? keys.filter((key) => key !== part.key) : [...keys, part.key])}>
                                Use the new version of “{part.label}”
                            </AcsCheck>
                        )}
                        {answer.note && <p className="pm-acs-small">{answer.note}</p>}
                        {answer.removed > 0 && (
                            <AcsState tone="warning">{answer.removed === 1 ? 'A picture or table is' : `${answer.removed} pictures or tables are`} not in the new version.</AcsState>
                        )}
                        <div className="pm-acs-ai-text"><PartText part={part} value={answer.value} /></div>
                        <details>
                            <summary>See the current version</summary>
                            <div className="pm-acs-ai-text"><PartText part={part} value={part.value} /></div>
                        </details>
                    </section>
                ))}
                {problems}
                {warning && <p className="pm-acs-small">{warning}</p>}
                {error && <AcsState tone="error" role="alert">{error}</AcsState>}
                <AcsActions>
                    <AcsButton disabled={saving} onClick={() => { router.reload(); onClose(); }}>Discard</AcsButton>
                    <AcsButton disabled={saving} onClick={() => { setResults(null); setFailed([]); setError(''); }}>Ask again</AcsButton>
                    <AcsButton type="submit" variant="primary" disabled={saving || !picked.length}>
                        {saving ? 'Saving…' : results.length > 1 ? `Save ${picked.length} of ${results.length} changes` : 'Save this version'}
                    </AcsButton>
                </AcsActions>
            </AcsForm>
        );
    }

    return (
        <AcsForm className="pm-acs-inline-edit pm-acs-ai-edit" onSubmit={ask}>
            <AcsTextarea label="What should AI change?" name="aiInstruction" rows={3} maxLength={1500} autoFocus disabled={!!progress} value={instruction}
                placeholder={onlyQuestions ? 'For example: make the wrong answers more believable' : 'For example: make this shorter and add a construction project example'} onChange={(event) => setInstruction(event.target.value)} />
            <div className="pm-acs-ai-ideas" role="group" aria-label="Suggestions">
                {(onlyQuestions ? acsQuestionIdeas : acsReadingIdeas).map((idea) => (
                    <button key={idea} type="button" disabled={!!progress} onClick={() => setInstruction((text) => acsAddIdea(text, idea))}>{idea}</button>
                ))}
            </div>
            <AcsSelect label="Where" name="aiWhere" value={where} disabled={!!progress} options={options} onChange={(event) => setWhere(event.target.value)} />
            <p className="pm-acs-small" role="status">
                {progress ? <AcsSpinner>AI is working: {progress.done} of {progress.total} {progress.total === 1 ? 'part' : 'parts'} done</AcsSpinner>
                    : `${chosen.length > 1 ? `AI goes through ${chosen.length} parts, one request each. ` : ''}You check the result before it is saved.`}
            </p>
            {same && <AcsState role="status">{same}</AcsState>}
            {problems}
            {error && <AcsState tone="error" role="alert">{error}</AcsState>}
            <AcsActions>
                <AcsButton onClick={progress ? stop : onClose}>{progress ? 'Stop' : 'Cancel'}</AcsButton>
                <AcsButton type="submit" variant="primary" disabled={!!progress}>{progress ? 'Working…' : 'Ask AI'}</AcsButton>
            </AcsActions>
        </AcsForm>
    );
}
