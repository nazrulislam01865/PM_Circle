import { AiChatMessage } from '@/components/ai/AiChatTranscript';
import { GrowthCommentComposer } from '@/components/community/GrowthCommentComposer';
import { router } from '@inertiajs/react';
import { useEffect, useId, useRef, useState } from 'react';
import { applicationUrl } from '@/lib/application-url';
export type Visibility = 'private' | 'public' | 'anonymous';
export type ResponseDraft = { body: string; visibility: Visibility };
type Criterion = {
    key: string;
    description?: string;
    points: number;
    max_points?: number;
    evidence?: string;
    positive?: string;
    improvement?: string;
    suggested_answer?: string;
    rational_alternative?: string;
};
export type OwnAnswer = {
    id: number;
    body: string;
    visibility: Visibility | null;
    ai_score?: number | null;
    ai_review_status?: 'queued' | 'completed' | 'failed' | null;
    ai_feedback?: {
        criteria?: Criterion[];
        strengths?: string[];
        gaps?: string[];
        next_actions?: string[];
        strength?: string;
        consider?: string;
        next_step?: string;
        disclaimer?: string;
    } | null;
};
export function GrowthResponseForm({
    scenarioId,
    draft,
    reviewAvailable,
    avatarName,
    avatarSrc,
    followUp = false,
    defaultVisibility = 'public',
}: {
    scenarioId: number;
    draft: ResponseDraft | null;
    reviewAvailable: boolean;
    avatarName: string;
    avatarSrc?: string | null;
    followUp?: boolean;
    defaultVisibility?: Visibility;
}) {
    const statusId = useId();
    const [body, setBody] = useState(draft?.body ?? '');
    // Responses are shared with every member, so there is no visibility choice; only the AI scoring stays
    // private to the author. A follow-up comment keeps the visibility of the response it adds to.
    const visibility = defaultVisibility;
    const [save, setSave] = useState('');
    const [busy, setBusy] = useState(false);
    const last = useRef(JSON.stringify(draft ?? { body: '', visibility: 'private' }));
    const serial = useRef<Promise<void>>(Promise.resolve());
    const dirty = useRef(false);
    const submitting = useRef(false);
    const active = useRef(true);
    useEffect(() => {
        active.current = true;
        return () => {
            active.current = false;
        };
    }, []);
    useEffect(() => {
        if (followUp || !dirty.current || submitting.current) return;
        const payload = { body, visibility };
        const key = JSON.stringify(payload);
        if (key === last.current) return;
        let relevant = true;
        const id = setTimeout(() => {
            serial.current = serial.current.then(async () => {
                if (!relevant || submitting.current || !active.current) return;
                try {
                    const res = await fetch(applicationUrl('/scenarios/' + scenarioId + '/response-draft'), {
                        method: 'PUT',
                        credentials: 'same-origin',
                        headers: {
                            'Content-Type': 'application/json',
                            Accept: 'application/json',
                            'X-CSRF-TOKEN':
                                document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ??
                                '',
                        },
                        body: key,
                    });
                    if (!res.ok) throw new Error();
                    last.current = key;
                    if (relevant && active.current) setSave('Draft saved privately.');
                } catch {
                    if (relevant && active.current)
                        setSave('Draft not saved. Keep this page open or submit your response.');
                }
            });
        }, 750);
        return () => {
            clearTimeout(id);
            relevant = false;
        };
    }, [body, visibility, scenarioId, followUp]);
    function send(): Promise<void> {
        if (submitting.current || Array.from(body.trim()).length < 2) return Promise.reject(new Error('Write at least 2 characters to submit.'));
        submitting.current = true;
        setBusy(true);
        return new Promise<void>((resolve, reject) => {
            void serial.current.then(() => {
                if (!active.current) { reject(new Error('Response submission cancelled.')); return; }
                router.post(
                    applicationUrl('/scenarios/' + scenarioId + '/responses'),
                    { body, visibility },
                    {
                        preserveScroll: true,
                        onSuccess: () => {
                            if (active.current) { dirty.current = false; setBody(''); setSave(''); }
                            resolve();
                        },
                        onError: (e) => reject(new Error(e.body ?? e.visibility ?? 'Submission failed. Please try again.')),
                        onHttpException: () => {
                            reject(new Error('Submission failed. Refresh the page and check your session.'));
                            return false;
                        },
                        onNetworkError: () => {
                            reject(new Error('Connection failed. Please try again.'));
                            return false;
                        },
                        onCancel: () => reject(new Error('Response submission cancelled. Please try again.')),
                        onFinish: () => {
                            reject(new Error('Submission did not complete. Please try again.'));
                            if (active.current) {
                                setBusy(false);
                                submitting.current = false;
                            }
                        },
                    },
                );
            }).catch((reason: unknown) => {
                if (active.current) { setBusy(false); submitting.current = false; }
                reject(reason);
            });
        });
    }
    const submitLabel = followUp ? 'Post comment' : reviewAvailable ? 'Submit for AI feedback' : 'Submit response';
    return (
        <section className="gc-response-compose" aria-busy={busy}>
            <GrowthCommentComposer
                avatarName={avatarName}
                avatarSrc={avatarSrc}
                canInteract
                onJoin={() => {}}
                allowMedia={false}
                allowMentions={false}
                maxLength={10000}
                unicodeLimit
                minLength={2}
                bodyValue={body}
                onBodyChange={(value) => {
                    dirty.current = true;
                    setSave('');
                    setBody(value);
                }}
                onSubmitText={send}
                placeholder={followUp ? 'Add a comment...' : 'What would you do and why?'}
                editorLabel={followUp ? 'Add another comment' : 'Write your response'}
                formLabel="Write your challenge response"
                describedBy={statusId}
                submitLabel={submitLabel}
            />
            <span id={statusId} role="status" className={save.startsWith('Draft not saved') ? 'small' : 'sr-only'}>{save}</span>
        </section>
    );
}

const icon = {
    good: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
    improve: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" /></>,
    next: <path d="M9 18h6M10 22h4M8 16c0-2-3-3-3-7a7 7 0 0 1 14 0c0 4-3 5-3 7" />,
};

/** A short rubric description is the criterion's name; a long one is scoring guidance, so the key names it. */
function criterionName(c: Criterion, index: number): string {
    const description = c.description?.trim() ?? '';
    if (description && description.length <= 60) return description.replace(/\.$/, '');
    const words = (c.key ?? '').replace(/_+/g, ' ').trim();
    return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Criterion ' + (index + 1);
}

export function GrowthAssessment({ answer }: { answer: OwnAnswer }) {
    const titleId = useId();
    const f = answer.ai_feedback;
    const status = answer.ai_review_status;
    if (status !== 'queued' && status !== 'failed' && answer.ai_score == null && !f) return null;
    const criteria = f?.criteria ?? [];
    // Every daily challenge is scored out of 10; a saved rubric with its own maximums wins.
    const max =
        criteria.length && criteria.every((c) => typeof c.max_points === 'number')
            ? criteria.reduce((sum, c) => sum + (c.max_points ?? 0), 0)
            : 10;
    const share = (points: number, of: number) => (of > 0 ? Math.min(100, Math.max(0, (points / of) * 100)) : 0);
    const overall = [
        { kind: 'good' as const, title: 'What worked well', items: f?.strengths ?? [f?.strength] },
        { kind: 'improve' as const, title: 'Room to improve', items: f?.gaps ?? [f?.consider] },
        { kind: 'next' as const, title: 'Try next', items: f?.next_actions ?? [f?.next_step] },
    ]
        .map((row) => ({ ...row, items: row.items.filter(Boolean) }))
        .filter((row) => row.items.length > 0);
    return (
        <section className="gc-eval" aria-labelledby={titleId}>
            <header className="gc-eval-header">
                <div>
                    <div className="gc-eval-title">
                        <svg aria-hidden="true" viewBox="0 0 24 24">
                            <path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2zM20 2v4M18 4h4" />
                        </svg>
                        <h3 id={titleId}>AI-assisted evaluation</h3>
                    </div>
                    <p className="gc-eval-subtitle">Private feedback, for your learning and growth.</p>
                </div>
                {answer.ai_score != null && (
                    <div className="gc-eval-ring">
                        <svg aria-hidden="true" viewBox="0 0 100 100">
                            <circle className="gc-eval-track" cx="50" cy="50" r="44" />
                            {answer.ai_score > 0 && (
                                <circle className="gc-eval-fill" cx="50" cy="50" r="44" pathLength="100"
                                    strokeDasharray={`${share(answer.ai_score, max)} 100`} />
                            )}
                        </svg>
                        <div>
                            <p className="gc-eval-score">{answer.ai_score}<small>/{max}</small></p>
                            <p className="gc-eval-score-label">Your score</p>
                        </div>
                    </div>
                )}
            </header>
            {status === 'queued' && (
                <div className="notice gc-review-pending">
                    <AiChatMessage role="assistant" typing />
                    <p role="status">Evaluation pending. Your response was saved.</p>
                </div>
            )}
            {status === 'failed' && (
                <p className="notice">Evaluation is unavailable. Your response was saved.</p>
            )}
            {criteria.length > 0 && (
                <div className="gc-eval-criteria">
                    {criteria.map((c, i) => {
                        const name = criterionName(c, i);
                        const comment = [c.positive, c.improvement].filter(Boolean).join(' ') || c.evidence;
                        return (
                            <article key={c.key ?? i}>
                                <div className="gc-eval-label">
                                    <h4>{name}</h4>
                                    <span>
                                        {c.points}
                                        {c.max_points != null ? '/' + c.max_points : ''}
                                    </span>
                                </div>
                                {c.max_points != null && c.max_points > 0 && (
                                    <div className="gc-eval-bar" role="progressbar" aria-label={name}
                                        aria-valuenow={c.points} aria-valuemin={0} aria-valuemax={c.max_points}>
                                        <span style={{ width: share(c.points, c.max_points) + '%' }} />
                                    </div>
                                )}
                                {comment && <p>{comment}</p>}
                            </article>
                        );
                    })}
                </div>
            )}
            {overall.length > 0 && (
                <div className="gc-eval-overall">
                    <h4>Overall feedback</h4>
                    {overall.map((row) => (
                        <div key={row.kind} className="gc-eval-feedback">
                            <span className={'gc-eval-icon gc-eval-' + row.kind}>
                                <svg aria-hidden="true" viewBox="0 0 24 24">{icon[row.kind]}</svg>
                            </span>
                            <div>
                                <h5>{row.title}</h5>
                                {row.items.map((text, i) => <p key={i}>{text}</p>)}
                            </div>
                        </div>
                    ))}
                </div>
            )}
            {f && (
                <p className="gc-eval-notice">
                    <svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
                    AI-generated educational feedback, not an official certification assessment.
                </p>
            )}
        </section>
    );
}
