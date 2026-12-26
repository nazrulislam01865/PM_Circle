import { applicationUrl } from '@/lib/application-url';
import { useInterviewEvaluation } from '@/components/interview/InterviewAiReview';
import { router } from '@inertiajs/react';
import { requestKey } from '@/lib/request-key';
import { CheckCircle2, Mic, Play, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Brief, Difficulty, Feedback, FlowPage, Intro, Wizard, professionFor } from '@/components/interview/InterviewFlow';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { InterviewCard, InterviewProgress } from '@/components/interview/InterviewShared';
import { interviewApi, interviewBase, questionModeHint, type InterviewAiOffer, type InterviewAiReceipt, type InterviewAnswer, type InterviewQuestion, type InterviewSession, type InterviewShell } from '@/components/interview/types';
import { useSpeechAnswer } from '@/components/interview/useSpeechAnswer';

type Props = { shell: InterviewShell; session: InterviewSession; questions: InterviewQuestion[]; answers: InterviewAnswer[]; aiReview?: InterviewAiOffer | null };
/** Matches the server rule in SubmitAnswerRequest. */
const ANSWER_LIMIT = 5000;
const finished = (answer?: InterviewAnswer) => Boolean(answer && ['evaluated', 'skipped'].includes(answer.status));
export default function Practice({ shell, session, questions, answers: initial, aiReview }: Props) {
    const [answers, setAnswers] = useState(initial);
    const [leaving, setLeaving] = useState(false);
    const [index, setIndex] = useState(() => { const first = questions.findIndex((_, i) => !finished(initial.find(a => a.position === i))); return first === -1 ? Math.max(0, questions.length - 1) : first; });
    const [text, setText] = useState(() => initial.find(a => a.position === index)?.answer ?? '');
    const [mode, setMode] = useState<'type'|'speak'>(() => initial.find(a => a.position === index)?.mode === 'speak' ? 'speak' : 'type');
    const [answerView, setAnswerView] = useState<'type'|'speak'>(session.mode==='speak'||mode==='speak'?'speak':'type');
    const answerInput = useRef<HTMLTextAreaElement>(null);
    const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [playStatus, setPlayStatus] = useState('');
    const drafts = useRef<Record<number, {text: string; mode: 'type' | 'speak'}>>({});
    const sending = useRef(false); const speech = useSpeechAnswer(value => { setText(value); setMode(session.mode === 'type' ? 'type' : 'speak'); }, text);
    const answer = answers.find(a => a.position === index); const question = questions[index];
    const updateAnswer = (saved: InterviewAnswer) => setAnswers(old => {
        const existing = old.find(a => a.position === saved.position);
        if (existing?.revision === saved.revision && existing?.ai_review?.request_id === saved.ai_review?.request_id
            && existing?.status === 'evaluated' && saved.status === 'pending') return old;
        return [...old.filter(a => a.position !== saved.position), saved];
    });
    const review = useInterviewEvaluation(`${interviewBase}/sessions/${session.id}/answers/${index}`, answer, updateAnswer);
    const evaluated = answer?.status === 'evaluated' && text.trim() === (answer?.answer ?? '').trim();
    const recording = speech.state !== 'idle';
    // An unknown provider outcome can stay open until an administrator resolves it: keep the answer locked, not the page.
    const stuck = review.pending && answer?.ai_review?.status === 'provider_status_unknown';
    const waiting = review.pending && !stuck;
    const tooLong = text.length > ANSWER_LIMIT;
    const unsaved = text.trim() !== '' && text.trim() !== (answer?.answer ?? '').trim();
    const canDictate = session.mode!=='type' && speech.supported && speech.secure;
    const last = index === questions.length - 1;
    useEffect(() => () => { if (typeof window !== 'undefined') window.speechSynthesis?.cancel(); }, []);
    const stopPlayback = () => { window.speechSynthesis?.cancel(); setPlayStatus(''); };
    const play = () => { stopPlayback(); if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') { setPlayStatus('Playback is not supported by this browser.'); return; } const utterance = new SpeechSynthesisUtterance(question.text); utterance.lang = 'en-US'; utterance.onend = () => setPlayStatus(''); utterance.onerror = () => setPlayStatus('Playback could not finish.'); setPlayStatus('Playing question…'); window.speechSynthesis.speak(utterance); };
    const navigate = (i: number, skipped = false) => { drafts.current[index] = {text: skipped ? '' : text, mode}; stopPlayback(); speech.reset(); const existing = answers.find(a => a.position === i); const savedDraft = drafts.current[i]; const value = savedDraft?.text ?? existing?.answer ?? ''; speech.replaceTranscript(value); setText(value); setMode(savedDraft?.mode ?? (existing?.mode === 'speak' ? 'speak' : 'type')); setAnswerView(session.mode==='speak'||(savedDraft?.mode??existing?.mode)==='speak'?'speak':'type'); setIndex(i); setError(''); };
    const save = async (skip = false) => {
        if (sending.current || recording || busy || (skip ? waiting : review.pending)) return false;
        if (!skip && !aiReview) { setError('AI evaluation is currently unavailable for your membership or configuration.'); return false; }
        if (!skip && !text.trim()) { setError('Enter an answer or choose Skip.'); return false; }
        if (!skip && tooLong) { setError(`Shorten your answer to ${ANSWER_LIMIT.toLocaleString('en-US')} characters or fewer.`); return false; }
        sending.current = true; setBusy(true); setError(''); stopPlayback();
        try {
            const response = await interviewApi<{answer: InterviewAnswer}>(`${interviewBase}/sessions/${session.id}/answer`, 'POST', {position:index, answer:skip ? '' : text.trim(), mode, skip});
            const saved = response.answer;
            updateAnswer(saved); setText(saved.answer ?? '');
            if (skip || saved.status === 'evaluated' || saved.status === 'pending') return true;
            if (!saved.id || !saved.revision || !aiReview) throw new Error('Unable to start evaluation.');
            const receipt = await interviewApi<InterviewAiReceipt>('/ai/requests', 'POST', {
                feature: 'interview_answer_review', client_request_key: requestKey(),
                subject: {answer_id: saved.id, answer_revision: saved.revision}, consent: true, accepted_credit_rate: aiReview.credit_rate, accepted_max_credits: aiReview.max_credits,
            });
            // Always read the server's persisted score, including idempotent completed requests.
            if (['completed', 'failed', 'cancelled'].includes(receipt.status)) {
                const latest = await interviewApi<{answer: InterviewAnswer}>(`${interviewBase}/sessions/${session.id}/answers/${index}`);
                updateAnswer(latest.answer);
            } else updateAnswer({...saved, status: 'pending', ai_review: receipt});
            return true;
        }
        catch (e) { setError(e instanceof Error ? e.message : 'Unable to save your answer.'); return false; }
        finally { sending.current = false; setBusy(false); }
    };
    const advance = async (skip = false) => {
        if (sending.current || recording || busy || (skip ? waiting : review.pending)) return;
        if (skip ? !(await save(true)) : !evaluated) { if (!skip) setError('Evaluate your answer before continuing, or choose Skip.'); return; }
        if (!last) { navigate(index + 1, skip); return; }
        setBusy(true); sending.current = true; setError('');
        try { const response = await interviewApi<{url: string}>(`${interviewBase}/sessions/${session.id}/finish`, 'POST'); router.visit(applicationUrl(response.url)); }
        catch (e) { setError(e instanceof Error ? e.message : 'Unable to finish your interview.'); }
        finally { sending.current = false; setBusy(false); }
    };
    const rows: [string, string | number][] = [['Profession', session.profession || professionFor(session.role)], ['Role',session.roleLabel || session.role],['Industry', session.industryLabel || session.industry], ['Level',session.experienceLabel || session.experience], ['JD experience', session.requestedExperience || 'Unspecified'], ['Questions',session.count], ['Estimated time',`≈ ${Math.round(session.durationSeconds / 60)} min`]];
    return <FlowPage shell={shell} rail={<><Brief rows={rows} coaching/><InterviewCard title="Leave this session"><p className="pm-if-note">Submitted answers stay saved. Any answer that you haven’t submitted will be lost.</p>{busy||recording||waiting ? <p className="pm-if-note" role="status">Wait for the current action before leaving.</p>:<button type="button" className="career-secondary" onClick={() => setLeaving(true)}>Leave &amp; resume later</button>}</InterviewCard></>}><Wizard step={2} left={index > 0 && <button type="button" className="pm-button pm-button-outline" disabled={busy || recording || waiting} onClick={() => navigate(index-1)}>Previous</button>} right={<><button type="button" className="pm-if-quiet" disabled={busy || recording || evaluated || waiting} onClick={() => void advance(true)}>Skip</button><button type="button" className={`pm-button ${evaluated ? '' : 'pm-button-outline'}`} disabled={busy || recording || !evaluated || review.pending} onClick={() => void advance()}>{last ? 'Finish & see results' : 'Next question'}</button></>}>
        <Intro title="Practice interview" description={`${session.roleLabel || session.role} · ${session.industryLabel || session.industry}`}/><div className="pm-if-between pm-if-question-meta"><strong className="career-tag">Practice · Question {index+1} of {questions.length}</strong><div className="pm-if-question-tags"><span className="pm-if-tag">{question.type_label ?? question.type}</span><Difficulty question={question}/></div></div><InterviewProgress value={index+1} max={questions.length}/><h3 className="pm-if-question" translate="no">{question.text}</h3>
        <div className="pm-if-strip"><button className="pm-button pm-button-outline" disabled={recording || busy} type="button" onClick={play}><Play size={15} fill="currentColor"/> Play question</button><button className="pm-if-quiet" type="button" onClick={stopPlayback}>Stop playback</button><span role="status" className="pm-if-note">{playStatus}</span></div>
        <div className="pm-if-answer-editor">
            <div className="career-actions" role="group" aria-label="Answer method">
                <button type="button" aria-pressed={answerView==='type'} className={answerView==='type'?'career-primary':'career-secondary'} disabled={busy || recording || review.pending} onClick={()=>{setAnswerView('type');setMode('type');}}>Type answer</button>
                {session.mode!=='type' && <button type="button" aria-pressed={answerView==='speak'} className={answerView==='speak'?'career-primary':'career-secondary'} disabled={busy || recording || review.pending} onClick={()=>setAnswerView('speak')}>Record answer</button>}
            </div>
            {answerView==='speak' && <div className="career-reveal">
                <p>{questionModeHint(speech.supported,speech.secure)}</p>
            </div>}
            <label htmlFor="interview-answer" className="pm-if-field">{answerView==='speak'?'Review or edit transcript':'Your answer'}</label>
            <textarea ref={answerInput} id="interview-answer" className="pm-input pm-if-answer" rows={9} placeholder="Use a real example. What did you do, and what happened?" value={text} readOnly={recording} disabled={busy || review.pending} aria-describedby="interview-dictation-status" onChange={e => { setText(e.target.value); speech.replaceTranscript(e.target.value); }}/>
            <span className={tooLong ? 'pm-interview-error' : 'pm-if-note'} role={tooLong ? 'alert' : undefined}>{text.length.toLocaleString('en-US')} / {ANSWER_LIMIT.toLocaleString('en-US')} characters{tooLong && ' · Shorten your answer to evaluate it.'}</span>
            <div className="pm-if-answer-actions">
                {answerView==='speak' && <button type="button" className={`career-secondary${recording?' is-recording':''}`} disabled={busy || review.pending || !canDictate || speech.state === 'stopping'} onClick={() => { if (recording) speech.stop(); else { stopPlayback(); speech.replaceTranscript(text); speech.start(); } }}>{recording ? <Square size={16} aria-hidden="true"/> : <Mic size={16} aria-hidden="true"/>}{speech.state === 'requesting' ? 'Cancel dictation' : speech.state === 'stopping' ? 'Finishing dictation…' : recording ? 'Stop dictation' : 'Start dictation'}</button>}
                <div className="pm-if-evaluate-action">{evaluated ? <span className="pm-if-evaluated" role="status"><CheckCircle2 size={18} aria-hidden="true"/> Evaluated</span> : <button className="pm-button" type="button" disabled={busy || recording || !text.trim() || tooLong || review.pending || !aiReview} onClick={() => void save()}>{stuck ? 'Evaluation delayed' : busy || review.pending ? 'Evaluating…' : answer?.status === 'evaluated' ? 'Evaluate again' : 'Evaluate with AI'}</button>}</div>
            </div>
            <span className="pm-if-note pm-if-dictation-status" id="interview-dictation-status" role="status">{!speech.secure ? 'Microphone access requires HTTPS or localhost.' : !speech.supported ? 'Live dictation is unavailable in this browser. Try Chrome or Edge.' : speech.status}</span>
            {speech.error && <p role="alert" className="pm-interview-error">{speech.error}</p>}
        </div>
        {!aiReview && !evaluated && !review.pending && <p className="pm-if-note">AI evaluation is currently unavailable. Please try later or skip this question.</p>}
        {review.pending && <div className="pm-if-between" role="status"><p className="pm-if-note">{answer?.ai_review?.status === 'provider_status_unknown' ? 'The AI service did not respond, so this answer has no score yet. Press Skip to continue.' : 'AI is evaluating your answer…'}</p><button type="button" className="pm-button pm-button-outline" disabled={review.checking} onClick={() => void review.check()}>Check status</button></div>}
        {review.error && <p role="alert" className="pm-interview-error">{review.error}</p>}
        {answer?.status === 'failed' && <p role="alert" className="pm-interview-error">AI evaluation did not complete. No score was assigned. You can evaluate again or skip.</p>}
        {evaluated && answer?.evaluation && <><Feedback evaluation={answer.evaluation}/><button type="button" className="career-secondary" onClick={()=>answerInput.current?.focus()}>Retry this answer</button></>}
        {error && <p role="alert" className="pm-interview-error">{error}</p>}
    </Wizard>
        <Dialog open={leaving} onOpenChange={setLeaving}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Leave this session?</DialogTitle>
                    <DialogDescription>{unsaved ? 'The answer you typed has not been submitted and will be lost. ' : ''}Submitted answers stay saved, and you can resume later.</DialogDescription>
                </DialogHeader>
                <div className="flex flex-wrap justify-end gap-2">
                    <button type="button" className="pm-button pm-button-outline" onClick={() => setLeaving(false)}>Keep practising</button>
                    <button type="button" className="pm-button" onClick={() => router.visit(applicationUrl(interviewBase))}>Leave session</button>
                </div>
            </DialogContent>
        </Dialog>
    </FlowPage>;
}
