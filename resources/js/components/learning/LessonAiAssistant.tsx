import { applicationUrl } from '@/lib/application-url';
import { AiChatMessage, AiChatTranscript } from '@/components/ai/AiChatTranscript';
import { plainFormattedText } from '@/components/learning/readingFormattingRanges';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { requestKey } from '@/lib/request-key';
import { CourseWorkspacePanel } from './CourseWorkspace';

type Message = { role: 'user' | 'assistant'; text: string; reference?: string | null; references?: number[]; followups?: string[] };
type Pending = { request_id: string; text: string };
type Session = { conversation_id: number | null; messages: Message[]; pending: Pending | null; credits: number; credits_available: number; billing_error?: string | null; max_chars: number };
type Receipt = { request_id: string; conversation_id: number; status: string; code?: string };
type RequestState = { status: string; code?: string; result?: { answer: string; nextStep: string; references?: number[]; suggested_followups?: string[] } };
export type LessonAiFocus = { focus?: 'reading' | 'practice' | 'overview' | 'revision' | 'example' | 'practice_review'; reading_section?: number; selection_start?: number; selection_length?: number };
export type LessonAiInvitation = { text: string; context: LessonAiFocus; label: string };
type DraftRequest = { key: string; text: string; language?: 'en' | 'bn'; context?: LessonAiFocus };

const pendingStates = ['queued', 'reserved', 'running', 'provider_status_unknown'];
const prompts: { text: string; language?: 'en' | 'bn'; focus: LessonAiFocus['focus'] }[] = [{ text: 'Explain in simple terms', focus: 'overview' }, { text: 'Explain in simple Bangla', language: 'bn', focus: 'overview' }, { text: 'Summarize this lesson', focus: 'overview' }, { text: 'Give a practical example', focus: 'example' }, { text: 'Help me revise', focus: 'revision' }];

function errorText(code?: string, status?: number) {
    if (status === 401 || status === 419) return 'Your session expired. Sign in again and reopen this lesson.';
    if (code === 'FEATURE_DAILY_LIMIT_REACHED') return 'Your daily Course AI request allowance has been reached. It resets at midnight UTC.';
    if (code === 'MEMBER_PERIOD_LIMIT_REACHED') return 'Your AI response or output-token allowance for this period has been reached. No new credits were charged.';
    if (code === 'COURSE_AI_DAILY_LIMIT') return 'Your shared daily AI reply allowance has been reached. It resets at midnight Dhaka time.';
    if (code === 'COURSE_AI_CYCLE_LIMIT') return 'Your membership cycle AI reply allowance has been reached. Check Plan & usage.';
    if (code === 'CONVERSATION_LIMIT_REACHED') return 'The reply allowance for this conversation has been reached.';
    if (code === 'AI_CONCURRENT_LIMIT' || code === 'COURSE_AI_CONCURRENT_LIMIT') return 'Another AI request is pending. Wait for it to finish or check its status.';
    if (code === 'CHAT_LIMIT_REACHED') return 'Your shared AI reply allowance has been reached. Check Plan & usage.';
    if (code === 'PROVIDER_QUOTA_EXHAUSTED') return 'The AI provider billing quota has been reached. Please contact support.';
    if (code === 'PROVIDER_RATE_LIMITED' || code === 'PROVIDER_UNAVAILABLE') return 'The AI provider is temporarily busy. Please try again later.';
    if (code === 'RATE_LIMITED') return 'Too many requests in a short time. Try again in one minute.';
    if (code === 'AI_CREDIT_RATE_NOT_CONFIGURED') return 'The AI Assistant credit charge is not configured. Please contact an administrator.';
    if (['DAILY_AI_BUDGET_REACHED','MONTHLY_AI_BUDGET_REACHED','FEATURE_AI_BUDGET_REACHED'].includes(code ?? '')) return 'The configured AI spending limit has been reached. Please contact support.';
    if (code?.startsWith('MODERATION_')) return 'The Course AI safety check could not be completed. Your answer was not published. Try again later.';
    if (code === 'PROVIDER_AUTH_FAILED' || code === 'PROVIDER_PERMISSION_DENIED' || code === 'PROVIDER_MODEL_NOT_FOUND') return 'The Course AI connection needs attention. Please contact support.';
    if (code === 'NOT_ENTITLED') return 'Your current membership does not include AI Assistant. Review your plan and usage.';
    if (code === 'LEDGER_RECONCILIATION_REQUIRED') return 'Your balance requires an administrator consistency check. No credits were charged.';
    if (code === 'INSUFFICIENT_CREDITS' || status === 402) return 'You do not have enough AI credits. Review your plan and usage.';
    if (code === 'FEATURE_DISABLED' || code === 'FEATURE_UNAVAILABLE' || code === 'PROVIDER_NOT_CONFIGURED') return 'AI Assistant is currently unavailable. Please try again later.';
    if (code === 'SUBJECT_NOT_ACCESSIBLE' || status === 404) return 'This lesson is no longer available. Reload the lesson and check your enrollment.';
    if (code === 'CHAT_POLICY_NOT_CONFIGURED' || code === 'MODEL_PRICE_NOT_APPROVED' || code === 'PROMPT_NOT_PUBLISHED' || code === 'BUDGET_NOT_CONFIGURED' || code === 'MODEL_NOT_ALLOWLISTED') return 'The course AI Assistant is not fully configured yet. Please contact support or try again later.';
    if (code === 'PRICE_CHANGED') return 'The AI credit price changed. Refresh the assistant before sending again.';
    if (code === 'CONVERSATION_BUSY') return 'A reply is already being prepared. Refresh the assistant to check it.';
    if (code === 'CONTENT_REJECTED') return 'The question did not pass the AI safety check. If it is a normal lesson question, try again or contact support.';
    if (code === 'COURSE_OUTPUT_REJECTED' || code === 'AI_REFUSED') return 'The AI could not provide a safe reply to this question. No reply credits were charged. Try again or contact support.';
    if (code === 'COURSE_AI_LANGUAGE_MISMATCH') return 'The AI replied in the wrong language. No reply credits were charged. Please try again.';
    if (code === 'INCOMPLETE_AI_RESPONSE' || code === 'INVALID_AI_RESPONSE') return 'The AI returned an incomplete or invalid reply. No reply credits were charged. Please try again.';
    if (code === 'PRACTICE_REFERENCE_CHANGED') return 'The practice scenario changed. Reload the lesson before submitting again.';
    if (code === 'PRACTICE_REFERENCE_TOO_LONG') return 'The practice reference exceeds the configured AI context limit. Please contact support.';
    if (code === 'MESSAGE_TOO_LONG' || status === 422) return 'Check the length of your question and try again.';
    return 'AI Assistant could not complete the request. Please try again.';
}

class AiRequestError extends Error {
    constructor(public status: number, public code?: string, message?: string) { super(code === 'INSUFFICIENT_CREDITS' && message ? message : errorText(code, status)); }
}

async function request<T>(url: string, signal: AbortSignal, body?: Record<string, unknown>): Promise<T> {
    const response = await fetch(applicationUrl(url), {
        signal, credentials: 'same-origin', cache: 'no-store',
        headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' } : {}) },
        ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw new AiRequestError(response.status, data?.code, data?.message);
    return data as T;
}

/** A single lesson-scoped chat. Its session is loaded only after the tab is opened. */
export function LessonAiAssistant({ courseSlug, lessonKey, headings, visible, onReference, invitation, activeReading, lessonTitle, moduleTitle, practice = false }: {
    courseSlug: string; lessonKey: string; headings: string[]; visible: boolean; onReference: (section: number) => void; invitation?: LessonAiInvitation | null; activeReading?: number | null; lessonTitle?: string; moduleTitle?: string | null; practice?: boolean;
}) {
    const [activated, setActivated] = useState(!practice);
    const [session, setSession] = useState<Session | null>(null);
    const [loading, setLoading] = useState(!practice);
    const [draft, setDraft] = useState('');
    const [focus, setFocus] = useState<LessonAiInvitation | null>(null);
    const draftInput = useRef<HTMLInputElement>(null);
    useEffect(() => { if (invitation) { setFocus(invitation); setDraft(invitation.text); draftInput.current?.focus({preventScroll:true}); } }, [invitation]);
    const [sending, setSending] = useState(false);
    const [sendingText, setSendingText] = useState('');
    const [pending, setPending] = useState<Pending | null>(null);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState<DraftRequest | null>(null);
    const [refresh, setRefresh] = useState(0);
    const [pollVersion, setPollVersion] = useState(0);
    const [pollPaused, setPollPaused] = useState(false);
    const submitLock = useRef(false);
    const controller = useRef<AbortController | null>(null);
    const url = `/ai/lesson-session?${new URLSearchParams({ course_slug: courseSlug, lesson_key: lessonKey, ...(practice ? {focus:'practice_review'} : {}) })}`;

    useEffect(() => () => controller.current?.abort(), []);
    useEffect(() => { setError(''); }, [url]);
    useEffect(() => {
        if (!activated) return;
        const abort = new AbortController();
        setLoading(true);
        void request<Session>(url, abort.signal).then(data => {
            if (abort.signal.aborted) return;
            setSession(data); setPending(data.pending); setPollPaused(false);
            if (data.billing_error) setError(errorText(data.billing_error));
        }).catch(e => { if (!abort.signal.aborted) setError(e instanceof Error ? e.message : 'Could not load AI Assistant.'); })
            .finally(() => { if (!abort.signal.aborted) setLoading(false); });
        return () => abort.abort();
    }, [url, refresh, activated]);

    useEffect(() => {
        if (!pending || pollPaused) return;
        const abort = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        let attempts = 0;
        const poll = async () => {
            try {
                const state = await request<RequestState>(`/ai/requests/${pending.request_id}`, abort.signal);
                if (abort.signal.aborted) return;
                if (state.status === 'completed' && typeof state.result?.answer === 'string') {
                    const answer = state.result;
                    setSession(old => old && ({ ...old, pending: null, messages: [...old.messages, { role: 'user', text: pending.text }, { role: 'assistant', text: answer.answer, reference: answer.nextStep, references: answer.references, followups: answer.suggested_followups }].slice(-60) as Message[] }));
                    setPending(null); setError(''); setRefresh(value=>value+1); return;
                }
                if (!pendingStates.includes(state.status)) {
                    setError(errorText(state.code)); setDraft(pending.text); setPending(null); setRefresh(value => value + 1); return;
                }
                if (state.status === 'provider_status_unknown') setError('The provider response is being reconciled. Your pending credits remain protected.');
                if (++attempts < 60) timer = setTimeout(() => void poll(), Math.min(5000, 2000 + attempts * 200));
                else { setPollPaused(true); setError('The reply is taking longer than expected. Check its status below.'); }
            } catch (e) {
                if (!abort.signal.aborted) { setPollPaused(true); setError(e instanceof AiRequestError ? e.message : 'Connection interrupted. Check the reply status to continue.'); }
            }
        };
        timer = setTimeout(() => void poll(), 1200);
        return () => { abort.abort(); clearTimeout(timer); };
    }, [pending, pollPaused, pollVersion]);

    const send = async (text: string, language?: 'en' | 'bn', context?: LessonAiFocus) => {
        if (!session || loading || pending || submitLock.current) return;
        if (!retry && session.billing_error) { setError(errorText(session.billing_error)); return; }
        if (!retry && session.credits_available < session.credits) { setError(errorText('INSUFFICIENT_CREDITS')); setRefresh(value => value + 1); return; }
        const message = text.trim();
        if (message.length < 2 || Array.from(message).length > session.max_chars) { setError(`Enter a question between 2 and ${session.max_chars} characters.`); return; }
        const operation = retry ?? { key: requestKey(), text: message, language, context: practice ? {focus:'practice_review'} : context ?? (focus && (!prompts.some(prompt => prompt.text === focus.text) || focus.text === message) ? focus.context : undefined) ?? (activeReading ? {reading_section: activeReading} : undefined) };
        submitLock.current = true; setSendingText(operation.text); setSending(true); setError('');
        if (!practice) setDraft('');
        const abort = new AbortController(); controller.current = abort;
        try {
            const receipt = await request<Receipt>('/ai/requests', abort.signal, {
                client_request_key: operation.key, feature: 'lesson_ai_assistant', subject: { course_slug: courseSlug, lesson_key: lessonKey, ...(operation.language ? { language: operation.language } : {}), ...operation.context },
                ...(session.conversation_id ? { conversation_id: session.conversation_id } : {}), message: operation.text, accepted_max_credits: session.credits,
            });
            if (abort.signal.aborted) return;
            setSession(old => old && ({ ...old, conversation_id: receipt.conversation_id }));
            setRetry(null); setDraft(''); setFocus(null); setPollPaused(false); setPending({ request_id: receipt.request_id, text: operation.text });
        } catch (e) {
            if (abort.signal.aborted) return;
            // An ambiguous network/5xx response must retry the exact same key and message.
            const ambiguous = !(e instanceof AiRequestError) || (e.code !== 'AI_CREDIT_RATE_NOT_CONFIGURED' && (e.status >= 500 || e.status === 200));
            setRetry(ambiguous ? operation : null); setDraft(operation.text);
            setError(e instanceof AiRequestError ? e.message : 'Connection interrupted. Retry the same question to avoid a duplicate charge.');
            if (e instanceof AiRequestError && ['INSUFFICIENT_CREDITS', 'PRICE_CHANGED'].includes(e.code ?? '')) setRefresh(value => value + 1);
        } finally {
            submitLock.current = false;
            if (!abort.signal.aborted) { setSending(false); setSendingText(''); }
        }
    };
    const disabled = loading || !session || sending || !!pending || !!retry;
    const billingBlocked = !!session?.billing_error;
    const submit = (event: FormEvent) => { event.preventDefault(); const language=prompts.find(prompt=>prompt.text===draft.trim() && prompt.text===focus?.text)?.language; void send(draft, language); };
    const renderMessage = (message: Message, index: number) => {
        const legacy = message.reference ? headings.indexOf(message.reference) + 1 : 0;
        const sections = [...new Set(message.references?.length ? message.references : [legacy])].filter(section=>Number.isInteger(section)&&section>0&&section<=headings.length);
        const actions = message.role === 'assistant' && <>{sections.map(section=><button key={section} type="button" className="pm-lesson-ai-reference" onClick={() => onReference(section)}>Lesson reference · {plainFormattedText(headings[section - 1])}</button>)}{!practice&&message.role==='assistant'&&index===((session?.messages.length??0)-1)&&!pending&&!sending&&!!message.followups?.length&&<div className="pm-lesson-ai-prompts">{message.followups.map(text=><button key={text} type="button" className="pm-guide-button is-outline" disabled={disabled} onClick={()=>{setDraft(text);setFocus(null);draftInput.current?.focus();}}>{text}</button>)}</div>}</>;
        return practice ? <div key={index} className={`pm-lesson-ai-turn is-${message.role}`}><p className="pm-lesson-ai-bubble">{message.text}</p>{actions}</div> : <AiChatMessage key={index} role={message.role} actions={actions}><p>{message.text}</p></AiChatMessage>;
    };
    const Panel = practice ? 'div' : CourseWorkspacePanel;
    const pendingQuestion = pending?.text ?? sendingText;
    const waiting = !!pending || sending;
    const messageCount = session?.messages.length ?? 0;
    const messages = practice ? <div className="pm-lesson-ai-messages" role="log" aria-live="polite" aria-label="Practice feedback">{session?.messages.slice(-2).map(renderMessage)}{pending && <><div className="pm-lesson-ai-turn is-user"><p className="pm-lesson-ai-bubble">{pending.text}</p></div><p className="pm-learn-v3-meta" role="status">Reviewing your answer…</p></>}</div> : <AiChatTranscript label="Lesson conversation" visible={visible} scrollKey={`${messageCount}:${waiting}:${pendingQuestion}`}>
        {!messageCount && !waiting && <AiChatMessage role="assistant">Send a question or try an example below.</AiChatMessage>}
        {session?.messages.map(renderMessage)}
        {waiting && <><AiChatMessage key={messageCount} role="user">{pendingQuestion}</AiChatMessage><AiChatMessage key={messageCount + 1} role="assistant" typing/></>}
    </AiChatTranscript>;
    return <div hidden={!visible} className="pm-lesson-ai-host"><Panel className={practice?'pm-lesson-practice-feedback':'pm-lesson-section pm-lesson-ai-panel pm-ai-chat-panel'}>
        {!practice&&<><div className="pm-lesson-ai-heading"><h2>PMwaypoint · AI Assistant</h2><p>{moduleTitle&&`${moduleTitle} · `}{lessonTitle ?? 'Ask a question about this lesson.'}</p></div>{messages}</>}
        <div className={practice ? 'pm-lesson-practice-feedback' : 'pm-ai-chat-footer'}>
        {loading && !session && <p className="pm-learn-v3-meta" role="status">{practice?'Checking AI availability…':'Loading AI Assistant…'}</p>}
        {error && <p className="pm-course-lesson-error" role="alert">{error}</p>}
        {pending && pollPaused && <button type="button" className="pm-guide-button is-outline pm-lesson-fit" onClick={() => { setError(''); setPollPaused(false); setPollVersion(v => v + 1); }}>Check status</button>}
        {!pending && retry && <button type="button" className="pm-guide-button is-outline pm-lesson-fit" disabled={sending} onClick={() => void send(retry.text, retry.language)}>Retry question</button>}
        {!pending && !retry && error && !loading && <button type="button" className="pm-guide-button is-outline pm-lesson-fit" disabled={sending} onClick={() => { setError(''); setRefresh(v => v + 1); }}>Refresh assistant</button>}
        {focus && <div className="pm-lesson-ai-focus"><span>Context · {focus.label}</span><button type="button" className="pm-lesson-ai-reference" disabled={!!retry||sending} onClick={()=>setFocus(null)}>Clear context</button></div>}
        <form className={practice?'pm-lesson-form':'pm-lesson-ai-form'} onSubmit={submit}>
            {practice?<><label className="pm-guide-field-label" htmlFor="practice-answer">Your answer</label><textarea id="practice-answer" className="pm-guide-control" rows={5} placeholder="Write your answer here…" value={draft} maxLength={session?.max_chars ?? 2000} disabled={sending||!!pending||!!retry} onFocus={()=>setActivated(true)} onChange={event=>{setActivated(true);setDraft(event.target.value);}}/></>:<input ref={draftInput} className="pm-guide-control" aria-label="Ask a question about this lesson" placeholder="Ask a question about this lesson..." value={draft} maxLength={session?.max_chars ?? 2000} disabled={disabled} onChange={event => setDraft(event.target.value)} />}
            <button type="submit" className="pm-guide-button" disabled={disabled || billingBlocked || draft.trim().length < 2}>{practice ? (sending ? 'Sending…' : 'Submit answer for AI feedback') : 'Send'}</button>
        </form>
        {!practice&&<div className="pm-lesson-ai-prompts">{prompts.map(prompt => <button key={prompt.text} type="button" className="pm-guide-button is-outline" disabled={disabled} onClick={() => { setDraft(prompt.text); setFocus({text:prompt.text,context:{focus:prompt.focus},label:'Lesson'}); draftInput.current?.focus(); }}>{prompt.text}</button>)}</div>}
        {session && <p className="pm-learn-v3-meta">{session.credits_available.toLocaleString()} available AI credits · {session.billing_error ? errorText(session.billing_error) : session.credits ? `${session.credits} AI ${session.credits === 1 ? 'credit' : 'credits'} per ${practice?'assessment':'reply'}.` : `No AI credits charged per ${practice?'assessment':'reply'}.`} {practice?' AI feedback is educational guidance.':' AI explanations are educational guidance.'}</p>}
        {practice&&(!!session?.messages.length||pending)&&messages}
        </div>
    </Panel></div>;
}
