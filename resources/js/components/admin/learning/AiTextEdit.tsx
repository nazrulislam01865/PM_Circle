import { acsAddIdea, acsAskAi, acsReadingIdeas, acsTextSections, type AcsAiAnswer } from '@/components/admin/ai-courses/acsAiEdit';
import { LessonFormattedText } from '@/components/learning/LessonFormattedText';
import { applicationUrl } from '@/lib/application-url';
import { useId, useState } from 'react';

/** The most text one request may change. Longer texts are changed section by section. */
const limit = 12000;

/** "Edit with AI" for one text of a library course. The new text goes into the form, which is saved as usual. */
export function AiTextEdit({ label, value, maxLength, disabled = false, onApply }: {
    label: string; value: string; maxLength: number; disabled?: boolean; onApply: (value: string) => void;
}) {
    const id = useId();
    const [open, setOpen] = useState(false);
    const [instruction, setInstruction] = useState('');
    const [where, setWhere] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [result, setResult] = useState<{ answer: AcsAiAnswer; whole: string; from: number; to: number } | null>(null);
    const sections = acsTextSections(value);
    const wholeFits = value.length <= limit;
    const place = where === '' && !wholeFits && sections.length ? '0' : where;

    const close = () => { setOpen(false); setResult(null); setError(''); };
    const ask = async () => {
        const section = place === '' ? null : sections[Number(place)];
        const from = section?.from ?? 0;
        const to = section?.to ?? value.length;
        const text = value.slice(from, to).trim();
        if (!instruction.trim()) return setError('Write what AI should change.');
        if (!text) return setError('Write some text first, then ask AI to change it.');
        setBusy(true); setError('');
        try {
            const answer = await acsAskAi(applicationUrl('/admin/learning/courses/ai-edit'), { instruction: instruction.trim(), kind: 'text', value: text });
            if (answer.changed) setResult({ answer, whole: value, from, to });
            else setError(answer.note || 'AI found nothing to change here.');
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'AI could not make this change. Try again.');
        } finally { setBusy(false); }
    };
    const apply = () => {
        if (!result) return;
        if (result.whole !== value) return setError('The text was changed after AI read it. Ask AI again so nothing is lost.');
        const after = value.slice(result.to);
        const next = `${value.slice(0, result.from)}${String(result.answer.value)}${after ? `\n\n${after}` : ''}`;
        if (Array.from(next).length > maxLength) return setError(`The new text is longer than ${maxLength} characters. Ask for a shorter version.`);
        onApply(next);
        setInstruction('');
        close();
    };

    if (!open) return <button type="button" className="pm-admin-button pm-ai-text-open" disabled={disabled} aria-label={`Edit ${label} with AI`} onClick={() => setOpen(true)}>Edit with AI</button>;
    return (
        <section className="pm-ai-text" aria-label={`Edit ${label} with AI`}>
            {result ? (
                <>
                    <div role="status"><strong>Check what AI changed</strong>{result.answer.note && <p className="pm-admin-meta">{result.answer.note}</p>}</div>
                    {result.answer.removed > 0 && <p className="pm-admin-error">{result.answer.removed === 1 ? 'A picture or table is' : `${result.answer.removed} pictures or tables are`} not in the new version.</p>}
                    <div className="pm-ai-text-result"><LessonFormattedText text={String(result.answer.value)} /></div>
                    <p className="pm-admin-meta">This replaces the text in the form. Save the course to keep it.</p>
                </>
            ) : (
                <>
                    <div className="pm-admin-field">
                        <label htmlFor={`${id}-change`}>What should AI change?</label>
                        <textarea id={`${id}-change`} rows={3} maxLength={1500} autoFocus disabled={busy} value={instruction} placeholder="For example: make this shorter and use simpler words" onChange={(event) => setInstruction(event.target.value)} />
                    </div>
                    <div className="pm-ai-text-ideas" role="group" aria-label="Suggestions">
                        {acsReadingIdeas.map((idea) => <button key={idea} type="button" disabled={busy} onClick={() => setInstruction((text) => acsAddIdea(text, idea))}>{idea}</button>)}
                    </div>
                    {sections.length > 1 && (
                        <div className="pm-admin-field">
                            <label htmlFor={`${id}-where`}>Where</label>
                            <select id={`${id}-where`} disabled={busy} value={place} onChange={(event) => setWhere(event.target.value)}>
                                {wholeFits && <option value="">All of the text</option>}
                                {sections.map((section, index) => <option key={section.from} value={index}>{section.title}</option>)}
                            </select>
                        </div>
                    )}
                    <p className="pm-admin-meta" role="status">{busy ? 'AI is working…' : 'You check the result before it is used.'}</p>
                </>
            )}
            {error && <p className="pm-admin-error" role="alert">{error}</p>}
            <div className="pm-course-admin-row-actions">
                <button type="button" className="pm-admin-button" disabled={busy} onClick={close}>{result ? 'Discard' : 'Cancel'}</button>
                {result && <button type="button" className="pm-admin-button" onClick={() => { setResult(null); setError(''); }}>Ask again</button>}
                <button type="button" className="pm-admin-button pm-admin-button-primary" disabled={busy} onClick={result ? apply : () => void ask()}>{result ? 'Use this text' : busy ? 'Working…' : 'Ask AI'}</button>
            </div>
        </section>
    );
}
