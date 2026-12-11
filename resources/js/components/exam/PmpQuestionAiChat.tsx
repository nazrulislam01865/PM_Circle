import { applicationUrl } from '@/lib/application-url';
import { AiChatMessage, AiChatTranscript } from '@/components/ai/AiChatTranscript';
import { requestKey } from '@/lib/request-key';
import { usePage } from '@inertiajs/react';
import { AlertCircle, ChevronDown, ChevronUp, LoaderCircle, MessageCircle, Send, Sparkles } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

type FeatureSettings = { enabled: boolean; cost: number; max_chars: number };
type ChatMessage = { id: number; role: 'user' | 'assistant'; content: string | { explanation?: string; answer?: string; nextStep?: string | null } };
type TokenBalance = { allocated: number; used: number; pending: number; remaining: number; reset_at: string };
type PendingRequest = { request_id: string; status: string };
type LimitBucket = { used: number; pending: number; limit: number; reset_at?: string };
type ChatSession = {
    conversation_id: number | null;
    first_completed: boolean;
    messages: ChatMessage[];
    pending: PendingRequest | null;
    credits_available: number;
    tokens: TokenBalance | null;
    features: { pmp_explain: FeatureSettings; pmp_followup: FeatureSettings };
    limits: { daily?: LimitBucket; cycle?: LimitBucket; conversation?: LimitBucket } | null;
    limit_error: string | null;
};
type AiReceipt = { request_id: string; status: string };

const errorMessages: Record<string, string> = {
    FEATURE_DISABLED: 'AI tutoring is not enabled for this account yet.',
    NOT_ENTITLED: 'An active Plus or Pro membership is required for exam AI tutoring.',
    AI_CREDIT_RATE_NOT_CONFIGURED: 'The AI tutor credit charge is not configured. Please contact an administrator.',
    INSUFFICIENT_CREDITS: 'You do not have enough AI credits for this message.',
    CHAT_LIMIT_REACHED: 'You have reached your AI chat limit. Check the reset time below.',
    CONVERSATION_LIMIT_REACHED: 'The AI reply limit for this question has been reached.',
    FIRST_EXPLANATION_REQUIRED: 'An initial explanation is required before follow-up messages.',
    EXPLANATION_ALREADY_AVAILABLE: 'Your initial explanation is saved below. You can continue chatting.',
    ALREADY_RUNNING: 'A reply for this question is already being prepared.',
    CONVERSATION_CLOSED: 'This conversation has been closed.',
    RATE_LIMITED: 'Too many requests. Please try again shortly.',
    PRICE_CHANGED: 'The credit price changed. Review the new price and send again.',
    PROVIDER_UNAVAILABLE: 'The AI provider is temporarily unavailable. No credits were charged for a failed reply.',
    AI_PROCESSING_FAILED: 'The AI reply could not be completed. Your reserved credits should be released.',
    PROMPT_NOT_PUBLISHED: 'The AI tutor is awaiting administrator configuration.',
    MODEL_PRICE_NOT_APPROVED: 'The AI model needs administrator pricing approval.',
    CHAT_POLICY_NOT_CONFIGURED: 'The administrator has not configured AI chat limits yet.',
    MODERATION_UNAVAILABLE: 'The AI safety service is unavailable.',
    TOKEN_ALLOCATION_NOT_CONFIGURED: 'Your PMP AI token allocation is awaiting administrator setup.',
    AI_TOKEN_LIMIT_REACHED: 'The PMP provider-token safety limit cannot cover another reply. This is separate from your available AI credits.',
};

function describeError(code: string, fallback = 'AI chat is temporarily unavailable. Please try again.'): string {
    return errorMessages[code] ?? fallback;
}

async function requestJson<T>(path: string, options?: RequestInit): Promise<T> {
    const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
    const response = await fetch(applicationUrl(path), {
        credentials: 'same-origin', cache: 'no-store',
        ...options,
        headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest',
            'X-CSRF-TOKEN': token, ...(options?.headers ?? {}) },
    });
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) {
        const code = data && typeof data === 'object' && 'code' in data && typeof data.code === 'string'
            ? data.code : '';
        if (response.status === 419) throw new Error('Your session expired. Refresh the page and sign in again.');
        if (response.status === 403) throw new Error(describeError(code, 'You cannot access this exam AI conversation.'));
        if (response.status === 404) throw new Error('This completed exam question is no longer available.');
        if (code === 'INSUFFICIENT_CREDITS' && data && typeof data === 'object' && 'message' in data && typeof data.message === 'string') throw new Error(data.message);
        throw new Error(describeError(code));
    }
    if (!data || typeof data !== 'object') throw new Error('The AI server returned an invalid response. Refresh and try again.');
    return data as T;
}

/** Question-specific chat: only IDs are submitted; exam content is fetched again by Laravel. */
export function PmpQuestionAiChat({ attemptId, questionId }: { attemptId: number; questionId: number }) {
    const warnLowBalance = usePage<{auth?: {user?: {settings?: {warn_low_balance?: boolean}} | null}}>().props.auth?.user?.settings?.warn_low_balance !== false;
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [session, setSession] = useState<ChatSession | null>(null);
    const [draft, setDraft] = useState('');
    const draftInput = useRef<HTMLTextAreaElement>(null);
    const [error, setError] = useState('');
    const [pending, setPending] = useState<PendingRequest | null>(null);
    const [pendingText, setPendingText] = useState('');
    const [sending, setSending] = useState(false);
    const inFlightKey = useRef<string | null>(null);
    const submitLock = useRef(false);
    const acceptedRequest = useRef(false);
    const mounted = useRef(true);
    const panelId = useId();
    const endpoint = `/exams/pmp/attempts/${attemptId}/questions/${questionId}/ai-chat`;

    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    const refresh = async () => {
        const data = await requestJson<ChatSession>(endpoint);
        if (mounted.current) {
            setSession(data);
            setPending(data.pending);
            if (!data.pending && acceptedRequest.current) {
                inFlightKey.current = null;
                acceptedRequest.current = false;
                setPendingText('');
            }
        }
        return data;
    };

    const toggle = async () => {
        if (open) { setOpen(false); return; }
        setOpen(true);
        setError('');
        setLoading(true);
        try { await refresh(); } catch (e) {
            if (mounted.current) setError(e instanceof Error ? e.message : 'Could not load this conversation.');
        } finally { if (mounted.current) setLoading(false); }
    };

    useEffect(() => {
        if (!open || !pending?.request_id) return;
        let stopped = false;
        let timer: ReturnType<typeof setTimeout>;
        let attempts = 0;
        const poll = async () => {
            try {
                const state = await requestJson<{ status: string; code?: string }>(`/ai/requests/${pending.request_id}`);
                if (stopped) return;
                if (state.status === 'completed' || state.status === 'failed' || state.status === 'cancelled') {
                    if (state.status !== 'completed') setError(describeError(state.code ?? 'AI_PROCESSING_FAILED'));
                    await refresh();
                    setPendingText('');
                    inFlightKey.current = null;
                    if (state.status === 'completed') setError('');
                    return;
                }
                if (state.status === 'provider_status_unknown') {
                    setError('The AI response is being reconciled. Your pending credits are protected.');
                }
            } catch {
                if (!stopped) setError('Connection interrupted. You can refresh the chat to check your reply.');
            }
            if (!stopped && attempts++ < 90) {
                timer = setTimeout(() => void poll(), Math.min(5000, 1500 + attempts * 250));
            } else if (!stopped) {
                setError('The reply is taking longer than expected. Use Refresh chat to check its status.');
            }
        };
        timer = setTimeout(() => void poll(), 1300);
        return () => { stopped = true; clearTimeout(timer); };
    }, [open, pending?.request_id, endpoint]);

    const isFollowup = Boolean(session?.first_completed);
    const feature = isFollowup ? 'pmp_followup' : 'pmp_explain';
    const settings = session?.features[feature];
    const maxChars = Math.min(2000, settings?.max_chars ?? 2000);
    const quotaReached = [session?.limits?.daily, session?.limits?.cycle, session?.limits?.conversation]
        .some(bucket => bucket && bucket.used + bucket.pending >= bucket.limit);
    const cannotSend = loading || !session || !settings?.enabled || Boolean(session.limit_error) ||
        Boolean(pending) || sending || quotaReached ||
        Boolean(session?.tokens && session.tokens.remaining === 0) ||
        session.credits_available < (settings?.cost ?? 0);

    const canSubmit = !cannotSend && (!isFollowup || draft.trim().length >= 2);
    const suggestedQuestions = ['Why is this correct?', 'Explain simply', 'Give an example'];
    const updateDraft = (value: string) => {
        setDraft(value);
        setError('');
        inFlightKey.current = null;
    };

    const send = async (event?: FormEvent) => {
        event?.preventDefault();
        if (cannotSend || !session || submitLock.current) return;
        const text = draft.trim();
        if (isFollowup && text.length < 2) { setError('Type a question with at least two characters.'); return; }
        if (text.length > maxChars) { setError(`Keep your message under ${maxChars} characters.`); return; }
        submitLock.current = true;
        setPendingText(text);
        setDraft('');
        setSending(true);
        setError('');
        try {
            // Reuse the same key on a network retry: no duplicate charge or chat slot.
            const key = inFlightKey.current ?? requestKey();
            inFlightKey.current = key;
            const receipt = await requestJson<AiReceipt>('/ai/requests', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    client_request_key: key, feature,
                    subject: { attempt_id: attemptId, question_id: questionId },
                    message: text || null,
                    accepted_max_credits: settings!.cost,
                }),
            });
            acceptedRequest.current = true;
            setDraft('');
            setPendingText(text);
            setPending({ request_id: receipt.request_id, status: receipt.status });
        } catch (e) {
            setDraft(text);
            setError(e instanceof Error ? e.message : 'Could not send your message.');
            // A changed price requires new explicit consent; never replay the stale price.
            if (e instanceof Error && e.message === errorMessages.PRICE_CHANGED) inFlightKey.current = null;
        } finally { submitLock.current = false; if (mounted.current) setSending(false); }
    };

    return <section className="pm-pmp-review-ai" aria-label="AI tutoring for this question">
        <div className="pm-review-question-footer">
            <button type="button" className="pm-review-outline-button pm-review-ai-toggle"
                onClick={() => void toggle()} aria-expanded={open} aria-controls={panelId}>
                <MessageCircle size={16} aria-hidden="true"/>
                Ask AI About This Answer
                {open ? <ChevronUp size={15} aria-hidden="true"/> : <ChevronDown size={15} aria-hidden="true"/>}
            </button>
        </div>
        {open && <div id={panelId} className="pm-review-ai-chat pm-ai-chat-panel pm-lesson-ai-host">
            <header className="pm-lesson-ai-heading pm-review-ai-heading">
                <div className="pm-review-ai-heading-copy">
                    <h3><Sparkles size={17} aria-hidden="true"/> PMP Question Tutor</h3>
                    <p>Discuss this completed question, its choices, your answer and the explanation.</p>
                </div>
                <button type="button" className="pm-guide-button pm-review-ai-refresh" disabled={loading || sending}
                    onClick={() => { setError(''); setLoading(true); void refresh().catch(() => setError('Could not refresh chat.')).finally(() => setLoading(false)); }}>
                    Refresh chat
                </button>
            </header>
            {loading && <p className="pm-review-ai-loading" role="status"><LoaderCircle className="pm-review-ai-spin" size={17}/> Loading your question chat…</p>}
            {session && <>
                <AiChatTranscript label="Question AI conversation" scrollKey={`${session.messages.length}:${Boolean(pending || sending)}:${pendingText}`}>
                    {session.messages.length === 0 && !pending && !sending && <div className="pm-review-ai-empty pm-review-ai-empty-card">
                        <p>Ask a question or choose a suggested prompt below.</p>
                        {!isFollowup && <p>Select Explain answer for a general explanation.</p>}
                    </div>}
                    {session.messages.map(message => {
                        const content = message.content;
                        const text = typeof content === 'string' ? content : (content.explanation ?? content.answer ?? '');
                        const next = typeof content === 'string' ? null : content.nextStep;
                        return <AiChatMessage key={message.id} role={message.role}><p>{text}</p>{next && <p className="pm-review-ai-next"><strong>Study next:</strong> {next}</p>}</AiChatMessage>;
                    })}
                    {(pending || sending) && <>{pendingText && <AiChatMessage role="user">{pendingText}</AiChatMessage>}<AiChatMessage role="assistant" typing/></>}
                </AiChatTranscript>
                <div className="pm-ai-chat-footer pm-review-ai-footer">
                    {error && <p className="pm-review-ai-error" role="alert"><AlertCircle size={16} aria-hidden="true"/> {error}</p>}
                    {session.limit_error && <p className="pm-review-ai-notice" role="status">{describeError(session.limit_error)}</p>}
                    {quotaReached && <p className="pm-review-ai-notice" role="status">Your daily, billing-cycle or question chat limit has been reached.</p>}
                    {warnLowBalance && ((session.tokens && session.tokens.allocated > 0 && session.tokens.remaining > 0 && session.tokens.remaining <= session.tokens.allocated * 0.1) || (settings?.enabled && settings.cost > 0 && session.credits_available >= settings.cost && session.credits_available < settings.cost * 2)) && <p className="pm-review-ai-notice" role="status">Your available credits or provider-token safety allowance is running low.</p>}
                    {session.tokens?.remaining === 0 && <p className="pm-review-ai-notice" role="status">Your PMP provider-token safety ceiling has been reached for this membership cycle.</p>}
                    {settings?.enabled && session.credits_available < settings.cost &&
                        <p className="pm-review-ai-notice" role="status">You need {settings.cost} AI credits for the next reply. Current balance: {session.credits_available}.</p>}
                    {!settings?.enabled && <p className="pm-review-ai-notice" role="status">AI chat for this question is not enabled by the administrator yet. Saved replies remain visible above.</p>}
                    {settings && <form className="pm-review-ai-composer" onSubmit={event => void send(event)}>
                        <div className="pm-review-ai-prompts" aria-label="Suggested questions">
                            {suggestedQuestions.filter(question => question.length <= maxChars).map(question => <button key={question} type="button" className="pm-review-ai-prompt" disabled={cannotSend}
                                onClick={() => { updateDraft(question); draftInput.current?.focus(); }}>{question}</button>)}
                        </div>
                        <label className="sr-only" htmlFor={`${panelId}-message`}>Your question</label>
                        <div className="pm-review-ai-input-row">
                            <textarea ref={draftInput} id={`${panelId}-message`} rows={2} maxLength={maxChars} value={draft}
                                className="pm-review-ai-textarea"
                                onChange={event => updateDraft(event.target.value)}
                                onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); if (canSubmit) void send(); } }}
                                disabled={cannotSend}
                                placeholder={isFollowup ? 'Ask a follow-up question…' : 'Ask a question about this answer…'} />
                            <button type="submit" className="pm-review-ai-send" disabled={!canSubmit}>
                                <Send size={16} aria-hidden="true"/>
                                {!isFollowup && !draft.trim() ? 'Explain answer' : 'Send'}
                            </button>
                        </div>
                        <div className="pm-review-ai-composer-bottom">
                            <div className="pm-review-ai-composer-info">
                                <p>{session.credits_available.toLocaleString()} AI credits available{settings.cost > 0 ? ` · ${settings.cost} credit${settings.cost === 1 ? '' : 's'} per reply` : ''}</p>
                                {draft.length > 0 && <p className="pm-review-ai-character-count">{draft.length}/{maxChars}</p>}
                            </div>
                        </div>
                    </form>}
                    <p className="pm-review-ai-disclaimer">AI guidance only, not official PMP scoring.{settings?.cost ? ' Failed replies are not billed.' : ''}</p>
                </div>
            </>}
            {!session && error && <div className="pm-ai-chat-footer pm-review-ai-footer"><p className="pm-review-ai-error" role="alert">{error}</p></div>}
        </div>}
    </section>;
}
