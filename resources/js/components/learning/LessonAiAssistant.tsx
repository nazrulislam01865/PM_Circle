import { useEffect, useRef, useState, type FormEvent } from 'react';
import { requestKey } from '@/lib/request-key';
import { CourseWorkspacePanel } from './CourseWorkspace';

type Message = { role: 'user' | 'assistant'; text: string; reference?: string | null };
type Pending = { request_id: string; text: string };
type Session = { conversation_id: number | null; messages: Message[]; pending: Pending | null; credits: number; max_chars: number };
type Receipt = { request_id: string; conversation_id: number; status: string; code?: string };
type RequestState = { status: string; code?: string; result?: { answer: string; nextStep: string } };
type DraftRequest = { key: string; text: string; language?: 'en' | 'bn' };

const pendingStates = ['queued', 'reserved', 'running', 'provider_status_unknown'];
const prompts = [{ text: 'Explain in simple terms', language: 'en' }, { text: 'Explain in simple Bangla', language: 'bn' }] as const;

function errorText(code?: string, status?: number) {
    if (status === 401 || status === 419) return 'Your session expired. Sign in again and reopen this lesson.';
    if (status === 429 || code?.includes('LIMIT_REACHED')) return 'Your AI reply limit has been reached. Please try again later.';
    if (code === 'NOT_ENTITLED') return 'Your current membership does not include AI Assistant. Review your plan and usage.';
    if (code === 'INSUFFICIENT_CREDITS' || status === 402) return 'You do not have enough AI credits. Review your plan and usage.';
    if (code === 'FEATURE_DISABLED' || code === 'FEATURE_UNAVAILABLE' || code === 'PROVIDER_NOT_CONFIGURED') return 'AI Assistant is currently unavailable. Please try again later.';
    if (code === 'SUBJECT_NOT_ACCESSIBLE' || status === 404) return 'This lesson is no longer available. Reload the lesson and check your enrollment.';
    if (code === 'CHAT_POLICY_NOT_CONFIGURED' || code === 'MODEL_PRICE_NOT_APPROVED' || code === 'PROMPT_NOT_PUBLISHED' || code === 'BUDGET_NOT_CONFIGURED' || code === 'MODEL_NOT_ALLOWLISTED') return 'The course AI Assistant is not fully configured yet. Please contact support or try again later.';
    if (code === 'PRICE_CHANGED') return 'The AI credit price changed. Refresh the assistant before sending again.';
    if (code === 'CONVERSATION_BUSY') return 'A reply is already being prepared. Refresh the assistant to check it.';
    if (code === 'CONTENT_REJECTED') return 'This question could not be processed. Please ask about the lesson in a different way.';
    if (code === 'MESSAGE_TOO_LONG' || status === 422) return 'Check the length of your question and try again.';
    return 'AI Assistant could not complete the request. Please try again.';
}

class AiRequestError extends Error {
    constructor(public status: number, public code?: string) { super(errorText(code, status)); }
}

async function request<T>(url: string, signal: AbortSignal, body?: Record<string, unknown>): Promise<T> {
    const response = await fetch(url, {
        signal, credentials: 'same-origin', cache: 'no-store',
        headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' } : {}) },
        ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw new AiRequestError(response.status, data?.code);
    return data as T;
}

/** A single lesson-scoped chat. Its session is loaded only after the tab is opened. */
export function LessonAiAssistant({ courseSlug, lessonKey, headings, visible, onReference }: {
    courseSlug: string; lessonKey: string; headings: string[]; visible: boolean; onReference: (section: number) => void;
}) {
    const [session, setSession] = useState<Session | null>(null);
    const [loading, setLoading] = useState(true);
    const [draft, setDraft] = useState('');
    const [sending, setSending] = useState(false);
    const [pending, setPending] = useState<Pending | null>(null);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState<DraftRequest | null>(null);
    const [refresh, setRefresh] = useState(0);
    const [pollVersion, setPollVersion] = useState(0);
    const [pollPaused, setPollPaused] = useState(false);
    const submitLock = useRef(false);
    const controller = useRef<AbortController | null>(null);
    const url = `/ai/lesson-session?${new URLSearchParams({ course_slug: courseSlug, lesson_key: lessonKey })}`;

    useEffect(() => () => controller.current?.abort(), []);
    useEffect(() => {
        const abort = new AbortController();
        setLoading(true); setSession(null); setError('');
        void request<Session>(url, abort.signal).then(data => {
            if (abort.signal.aborted) return;
            setSession(data); setPending(data.pending); setPollPaused(false);
        }).catch(e => { if (!abort.signal.aborted) setError(e instanceof Error ? e.message : 'Could not load AI Assistant.'); })
            .finally(() => { if (!abort.signal.aborted) setLoading(false); });
        return () => abort.abort();
    }, [url, refresh]);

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
                    setSession(old => old && ({ ...old, pending: null, messages: [...old.messages, { role: 'user', text: pending.text }, { role: 'assistant', text: answer.answer, reference: answer.nextStep }].slice(-60) as Message[] }));
                    setPending(null); setError(''); return;
                }
                if (!pendingStates.includes(state.status)) {
                    setError(errorText(state.code)); setDraft(pending.text); setPending(null); return;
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

    const send = async (text: string, language?: 'en' | 'bn') => {
        if (!session || loading || pending || submitLock.current) return;
        const message = text.trim();
        if (message.length < 2 || Array.from(message).length > session.max_chars) { setError(`Enter a question between 2 and ${session.max_chars} characters.`); return; }
        const operation = retry ?? { key: requestKey(), text: message, language };
        submitLock.current = true; setSending(true); setError('');
        const abort = new AbortController(); controller.current = abort;
        try {
            const receipt = await request<Receipt>('/ai/requests', abort.signal, {
                client_request_key: operation.key, feature: 'lesson_ai_assistant', subject: { course_slug: courseSlug, lesson_key: lessonKey, ...(operation.language ? { language: operation.language } : {}) },
                ...(session.conversation_id ? { conversation_id: session.conversation_id } : {}), message: operation.text, accepted_max_credits: session.credits,
            });
            if (abort.signal.aborted) return;
            setSession(old => old && ({ ...old, conversation_id: receipt.conversation_id }));
            setRetry(null); setDraft(''); setPollPaused(false); setPending({ request_id: receipt.request_id, text: operation.text });
        } catch (e) {
            if (abort.signal.aborted) return;
            // An ambiguous network/5xx response must retry the exact same key and message.
            const ambiguous = !(e instanceof AiRequestError) || e.status >= 500 || e.status === 200;
            setRetry(ambiguous ? operation : null); setDraft(operation.text);
            setError(e instanceof AiRequestError ? e.message : 'Connection interrupted. Retry the same question to avoid a duplicate charge.');
        } finally {
            submitLock.current = false;
            if (!abort.signal.aborted) setSending(false);
        }
    };
    const disabled = loading || !session || sending || !!pending || !!retry;
    const submit = (event: FormEvent) => { event.preventDefault(); void send(draft); };
    const renderMessage = (message: Message, index: number) => {
        const section = message.reference ? headings.indexOf(message.reference) + 1 : 0;
        return <div key={index} className={`pm-lesson-ai-turn is-${message.role}`}><p className="pm-lesson-ai-bubble">{message.text}</p>{message.role === 'assistant' && section > 0 && <button type="button" className="pm-lesson-ai-reference" onClick={() => onReference(section)}>Lesson reference · {headings[section - 1]}</button>}</div>;
    };
    return <div hidden={!visible} className="pm-lesson-ai-host"><CourseWorkspacePanel className="pm-lesson-section pm-lesson-ai-panel">
        <div className="pm-lesson-ai-heading"><h2>AI Assistant</h2><p>Ask a question about this lesson.</p></div>
        <div className="pm-lesson-ai-prompts">{prompts.map(prompt => <button key={prompt.language} type="button" className="pm-guide-button is-outline" disabled={disabled} onClick={() => void send(prompt.text, prompt.language)}>{prompt.text}</button>)}</div>
        {loading && <p className="pm-learn-v3-meta" role="status">Loading AI Assistant…</p>}
        <div className="pm-lesson-ai-messages" role="log" aria-live="polite" aria-label="Lesson conversation">{session?.messages.map(renderMessage)}{pending && <><div className="pm-lesson-ai-turn is-user"><p className="pm-lesson-ai-bubble">{pending.text}</p></div><p className="pm-learn-v3-meta" role="status">Preparing your reply…</p></>}</div>
        {error && <p className="pm-course-lesson-error" role="alert">{error}</p>}
        {pending && pollPaused && <button type="button" className="pm-guide-button is-outline pm-lesson-fit" onClick={() => { setError(''); setPollPaused(false); setPollVersion(v => v + 1); }}>Check status</button>}
        {!pending && retry && <button type="button" className="pm-guide-button is-outline pm-lesson-fit" disabled={sending} onClick={() => void send(retry.text, retry.language)}>Retry question</button>}
        {!pending && !retry && error && !loading && <button type="button" className="pm-guide-button is-outline pm-lesson-fit" disabled={sending} onClick={() => setRefresh(v => v + 1)}>Refresh assistant</button>}
        <form className="pm-lesson-ai-form" onSubmit={submit}>
            <input className="pm-guide-control" aria-label="Ask a question about this lesson" placeholder="Ask a question about this lesson..." value={draft} maxLength={session?.max_chars ?? 2000} disabled={disabled} onChange={event => setDraft(event.target.value)} />
            <button type="submit" className="pm-guide-button" disabled={disabled || draft.trim().length < 2}>{sending ? 'Sending…' : 'Send'}</button>
        </form>
        {session && <p className="pm-learn-v3-meta">{session.credits ? `${session.credits} AI ${session.credits === 1 ? 'credit' : 'credits'} per reply.` : 'No AI credits charged per reply.'} AI explanations are educational guidance.</p>}
    </CourseWorkspacePanel></div>;
}
