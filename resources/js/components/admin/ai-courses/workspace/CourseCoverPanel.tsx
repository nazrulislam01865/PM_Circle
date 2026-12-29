import { GenerationProgress, GenerationUsage, money } from '@/components/admin/ai/GenerationUsage';
import { applicationUrl } from '@/lib/application-url';
import type { AcsCourseCover, AcsStage } from '@/types/ai-courses';
import { router } from '@inertiajs/react';
import { useRef, useState } from 'react';
import { AcsConfirmDialog } from '../AcsConfirmDialog';
import { AcsTextarea } from '../AcsField';
import { AcsActions, AcsButton, AcsCard, AcsLink, AcsState, AcsTag } from '../AcsPrimitives';
import { acsPaths, acsUrl } from '../routes';
import { ImageChange, ImageVersions } from './ImageTools';
import { coverAction, coverPending, coverReady } from './cover-state';
import { stay } from './types';

/** The author may decide on the cover even while image generation is switched off. */
const offeredTo = (cover: AcsCourseCover) => !!cover.canDecide;

export function CourseCoverPanel({ cover, title, stage, draftId, step, canReopen, planBlocker, onPreview }: {
    cover: AcsCourseCover;
    title: string;
    stage: AcsStage;
    draftId: number;
    step: number;
    canReopen: boolean;
    /** Why the lesson plan is not ready yet; null once a cover can be made from it. */
    planBlocker: string | null;
    onPreview: (version: string | null) => void;
}) {
    // The description waiting for the author to confirm a replacement; null while no confirmation is open.
    const [confirm, setConfirm] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [requestError, setRequestError] = useState('');
    const [failedPreview, setFailedPreview] = useState<string | null>(null);
    // Kept for this tab, so a trip to AI settings does not lose what was typed.
    const promptKey = `pm-course-cover-prompt-${draftId}`;
    const [prompt, setPrompt] = useState(() => {
        try { return window.sessionStorage.getItem(promptKey) ?? cover.prompt; } catch { return cover.prompt; }
    });
    const sending = useRef(false);
    const action = coverAction(cover);
    const locked = stage === 'approved' || stage === 'published';
    const preview = coverReady(cover) && cover.previewUrl ? applicationUrl(cover.previewUrl) : null;
    // The buttons stay on screen when they cannot be used yet, with the reason beside them.
    const offered = !locked && !coverPending(cover) && cover.status !== 'unknown';
    const replacing = action === 'regenerate';
    const blocked = action ? null : !cover.enabled ? 'Cover generation is switched off. Set up the image connection in AI settings, then come back here.'
        : planBlocker ? `${planBlocker} The cover is made from your lesson plan.` : 'You do not have permission to generate a cover for this course.';
    const inUse = cover.versions?.find((version) => version.current);
    const send = (direction: string, change?: string, done?: () => void) => {
        if (!action || sending.current) return;
        sending.current = true;
        setBusy(true);
        setConfirm(null);
        setRequestError('');
        router.post(applicationUrl(cover.generateUrl), {
            regenerate: action === 'regenerate',
            ...(change ? { change } : { prompt: direction }),
            ...(action === 'regenerate' && cover.version ? { cover_version: cover.version } : {}),
        }, {
            ...stay,
            onSuccess: () => done?.(),
            onError: (errors) => setRequestError(String(errors.cover ?? errors.prompt ?? Object.values(errors)[0] ?? 'Could not queue the cover.')),
            onFinish: () => { sending.current = false; setBusy(false); },
        });
    };

    const remove = () => {
        if (sending.current) return;
        sending.current = true;
        setBusy(true);
        setRequestError('');
        router.delete(applicationUrl(cover.removeUrl), {
            ...stay,
            onError: (errors) => setRequestError(String(errors.cover ?? 'Could not remove the cover.')),
            onFinish: () => { sending.current = false; setBusy(false); },
        });
    };

    const decide = (choice: 'approve' | 'restore', image: string) => {
        if (sending.current) return;
        sending.current = true;
        setBusy(true);
        setRequestError('');
        router.post(acsUrl.coverDecision(draftId), { action: choice, image }, {
            ...stay,
            onError: (errors) => setRequestError(String(errors.cover ?? Object.values(errors)[0] ?? 'Could not save your decision.')),
            onFinish: () => { sending.current = false; setBusy(false); },
        });
    };

    const request = (direction: string) => replacing ? setConfirm(direction) : send(direction);

    return (
        <AcsCard title={cover.required ? 'Course cover' : 'Course cover (optional)'}>
            {preview && inUse && !locked && (
                <div className="pm-acs-visual-tools pm-acs-cover-decision">
                    <AcsTag tone={cover.approved ? 'green' : 'ink'}>{cover.approved ? 'Approved' : 'Check this'}</AcsTag>
                    {cover.canRemove && <AcsButton disabled={busy} onClick={remove}>Reject</AcsButton>}
                    {!cover.approved && offeredTo(cover) && <AcsButton variant="primary" disabled={busy} onClick={() => decide('approve', inUse.id)}>Approve</AcsButton>}
                </div>
            )}
            {preview && (
                failedPreview === preview ? (
                    <AcsState tone="warning" role="status">
                        The saved image could not be displayed.{' '}
                        <AcsButton onClick={() => setFailedPreview(null)}>Reload preview</AcsButton>
                    </AcsState>
                ) : (
                    <img className="pm-acs-course-cover" src={preview} key={preview}
                        alt={`Course cover for ${title}`}
                        onLoad={() => onPreview(cover.version)}
                        onError={() => { setFailedPreview(preview); onPreview(null); }} />
                )
            )}
            <div aria-live="polite">
                {coverPending(cover) ? (
                    <GenerationProgress title={cover.status === 'queued' ? 'Cover queued' : 'Generating cover'} queued={cover.status === 'queued'} usage={cover.spend} />
                ) : cover.status === 'unknown' ? (
                    <AcsState tone="warning">The image provider did not confirm the result. Check AI activity before making another request; no retry was sent.</AcsState>
                ) : cover.status === 'failed' ? (
                    <AcsState tone="warning">{cover.error || 'No cover was generated. Check the image connection before retrying.'}</AcsState>
                ) : cover.status === 'stale' ? (
                    <AcsState tone="warning">The course brief or outline changed. Generate a new cover that matches this version.</AcsState>
                ) : preview ? (
                    <p className="pm-acs-small">{cover.approved ? 'Lesson pictures follow the style, setting and characters of this cover.'
                        : 'Approve it when it fits the course. Lesson pictures are then made with the same style, setting and characters.'}</p>
                ) : (
                    <p>{cover.required ? 'Your automatic cover is made when the lesson plan is ready.' : 'No cover yet. Generate one, or publish without a cover.'}</p>
                )}
            </div>
            {cover.enabled && cover.status === 'failed' && cover.setupHref && <p><AcsLink href={cover.setupHref}>Check Course AI Setup</AcsLink></p>}
            {locked && !coverPending(cover) && !preview && (
                <p className="pm-acs-small">
                    {canReopen ? <>Reopen the draft {step !== 5 && <>in <AcsLink href={acsPaths.workspace(draftId, 5)}>Publish &amp; Versions</AcsLink> </>}
                        to add a cover, then review and publish the new version.</> : 'An authorized course editor can reopen this draft to add a cover.'}
                    {' '}The current catalogue version is unchanged.
                </p>
            )}
            {requestError && <AcsState tone="warning" role="alert">{requestError}</AcsState>}
            {!coverPending(cover) && !!cover.versions?.length && (
                <ImageVersions versions={cover.versions} label="the cover" busy={busy} canUse={!locked && offeredTo(cover) && cover.status !== 'unknown'} onUse={(version) => decide('restore', version.id)} />
            )}
            {offered && (
                <ImageChange name="cover" canEdit={!!preview && !!inUse && !!action} busy={busy} onEdit={(change, done) => send('', change, done)}>
                <div className="pm-acs-form pm-acs-stack">
                    <AcsTextarea label="Describe the cover you want (optional)" name="coverPrompt" maxLength={4000} value={prompt} disabled={busy}
                        placeholder="E.g. A small team around a warehouse map, flat illustration, calm blue tones"
                        onChange={(event) => {
                            setPrompt(event.target.value);
                            try { window.sessionStorage.setItem(promptKey, event.target.value); } catch { /* not remembered */ }
                        }} />
                    <p className="pm-acs-small">Type a description and click Generate from prompt, or click Auto generate to let AI choose.</p>
                    <AcsActions>
                        <AcsButton disabled={busy || !action} onClick={() => request('')}>{replacing ? 'Auto regenerate' : 'Auto generate'}</AcsButton>
                        <AcsButton variant="primary" disabled={busy || !action || !prompt.trim()} onClick={() => request(prompt.trim())}>
                            {busy ? 'Requesting cover…' : replacing ? 'Regenerate from prompt' : 'Generate from prompt'}
                        </AcsButton>
                    </AcsActions>
                </div>
                </ImageChange>
            )}
            {offered && blocked && (
                <AcsState tone="warning" role="status">
                    {blocked}{' '}
                    {!cover.enabled && (cover.setupHref ? <AcsLink href={cover.setupHref}>Open AI settings</AcsLink> : 'Ask an administrator to set it up.')}
                </AcsState>
            )}
            {cover.canRemove && !(preview && inUse) && (
                <AcsActions>
                    <AcsButton disabled={busy} onClick={remove}>{preview ? 'Remove cover' : 'Continue without a cover'}</AcsButton>
                </AcsActions>
            )}
            {!coverPending(cover) && <GenerationUsage usage={cover.spend} />}
            {!!cover.usage?.length && (
                <details className="pm-acs-small pm-acs-cover-usage">
                    <summary>Tokens and cost per image</summary>
                    <ul>{cover.usage.map((row, index) => (
                        <li key={row.id}>
                            <span>{`#${cover.usage!.length - index}`} · {new Date(row.at).toLocaleString()}{!row.completed && (coverPending(cover) && index === 0 ? ' · in progress' : ' · not completed')}</span>
                            <span>{`${(row.inputTokens + row.outputTokens).toLocaleString()} tokens · ${money(row.cost)}`}<small>{` (input ${row.inputTokens.toLocaleString()} · output ${row.outputTokens.toLocaleString()})`}</small></span>
                        </li>
                    ))}</ul>
                </details>
            )}
            <AcsConfirmDialog open={confirm !== null && !!action} title="Request a new course cover?" confirmLabel="Generate new cover"
                busy={busy} onConfirm={() => send(confirm ?? '')} onClose={() => setConfirm(null)}>
                <p>This sends a new image request using the course cover budget. The current cover is kept, so you can go back to it.</p>
            </AcsConfirmDialog>
        </AcsCard>
    );
}
