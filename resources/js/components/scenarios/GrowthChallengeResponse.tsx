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
const words = (value: string) => (value.trim() ? value.trim().split(/\s+/).length : 0);

export function GrowthResponseForm({
    scenarioId,
    draft,
    reviewAvailable,
    avatarName,
    avatarSrc,
}: {
    scenarioId: number;
    draft: ResponseDraft | null;
    reviewAvailable: boolean;
    avatarName: string;
    avatarSrc?: string | null;
}) {
    const statusId = useId();
    const [body, setBody] = useState(draft?.body ?? '');
    const [visibility, setVisibility] = useState<Visibility>(draft?.visibility ?? 'private');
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
        if (!dirty.current || submitting.current) return;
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
    }, [body, visibility, scenarioId]);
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
                        onSuccess: () => resolve(),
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
    const submitLabel = reviewAvailable ? 'Submit for AI feedback' : 'Submit response';
    return (
        <section className="card gc-response-compose" aria-busy={busy}>
            <GrowthCommentComposer
                avatarName={avatarName}
                avatarSrc={avatarSrc}
                canInteract
                onJoin={() => {}}
                allowMedia={false}
                allowMentions={false}
                maxLength={10000}
                minLength={2}
                bodyValue={body}
                onBodyChange={(value) => {
                    dirty.current = true;
                    setSave('');
                    setBody(value);
                }}
                onSubmitText={send}
                placeholder="What would you do and why?"
                editorLabel="Write your response"
                formLabel="Write your challenge response"
                describedBy={statusId}
                submitLabel={submitLabel}
            />
            <p id={statusId} className="small">
                80–200 words suggested.{' '}
                {body.length > 0 && Array.from(body.trim()).length < 2 && 'Write at least 2 characters to submit. '}
                {words(body) > 0 && words(body) + ' words. '}
                <span role="status">{save || 'Drafts are saved privately to your account.'}</span>
            </p>
            <div className="filters">
                <label>
                    Response visibility
                    <select
                        value={visibility}
                        disabled={busy}
                        onChange={(e) => {
                            dirty.current = true;
                            setSave('');
                            setVisibility(e.target.value as Visibility);
                        }}
                    >
                        <option value="private">Private</option>
                        <option value="public">Public</option>
                        <option value="anonymous">Anonymous</option>
                    </select>
                </label>
                <p className="small">{submitLabel} using the send icon above.</p>
            </div>
        </section>
    );
}

export function GrowthAssessment({ answer }: { answer: OwnAnswer }) {
    const f = answer.ai_feedback;
    const status = answer.ai_review_status;
    const max =
        f?.criteria?.length && f.criteria.every((c) => typeof c.max_points === 'number')
            ? f.criteria.reduce((sum, c) => sum + (c.max_points ?? 0), 0)
            : null;
    if (status !== 'queued' && status !== 'failed' && answer.ai_score == null && !f) return null;
    const renderGroup = (title: string, items: (string | undefined)[]) => {
        const text = items.filter(Boolean);
        return text.length > 0 ? (
            <section className="gc-note">
                <h4>{title}</h4>
                {text.map((s, i) => (
                    <p key={i}>{s}</p>
                ))}
            </section>
        ) : null;
    };
    return (
        <div className="card">
            <div className="between">
                <div>
                    <h3>AI-assisted evaluation</h3>
                    <p className="small">Private feedback, for learning only.</p>
                </div>
                {answer.ai_score != null && (
                    <div className="meter">
                        <span>
                            {answer.ai_score}
                            {max ? <small>/{max}</small> : <small> pts</small>}
                        </span>
                    </div>
                )}
            </div>
            {status === 'queued' && (
                <div className="notice gc-review-pending">
                    <AiChatMessage role="assistant" typing />
                    <p role="status">Evaluation pending. Your response was saved.</p>
                </div>
            )}
            {status === 'failed' && (
                <p className="notice">Evaluation is unavailable. Your response was saved.</p>
            )}
            {(f?.criteria ?? []).map((c, i) => (
                <div key={c.key ?? i} className="gc-criterion">
                    <div className="between">
                        <span>{c.description ?? 'Criterion ' + (i + 1)}</span>
                        <b>
                            {c.points}
                            {c.max_points != null ? '/' + c.max_points : ''}
                        </b>
                    </div>
                    {c.max_points != null && c.max_points > 0 && (
                        <progress
                            aria-label={c.description ?? 'Criterion'}
                            max={c.max_points}
                            value={c.points}
                        />
                    )}
                    {(c.evidence ||
                        c.positive ||
                        c.improvement ||
                        c.suggested_answer ||
                        c.rational_alternative) && (
                        <details>
                            <summary>View assessment</summary>
                            {renderGroup('What you said', [c.evidence])}
                            {renderGroup('What worked well', [c.positive])}
                            {renderGroup('Room to improve', [c.improvement])}
                            {renderGroup('How you could answer', [c.suggested_answer])}
                            {renderGroup('When your approach could work', [c.rational_alternative])}
                        </details>
                    )}
                </div>
            ))}
            {f && (
                <>
                    <div className="line" />
                    {renderGroup('What worked well', f.strengths ?? [f.strength])}
                    {renderGroup('Room to improve', f.gaps ?? [f.consider])}
                    {renderGroup('Try next', f.next_actions ?? [f.next_step])}
                    {f.disclaimer && <p className="small">{f.disclaimer}</p>}
                </>
            )}
        </div>
    );
}
