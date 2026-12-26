import { applicationUrl } from '@/lib/application-url';
import type { AcsCourseCover, AcsStage } from '@/types/ai-courses';
import { router } from '@inertiajs/react';
import { useRef, useState } from 'react';
import { AcsConfirmDialog } from '../AcsConfirmDialog';
import { AcsActions, AcsButton, AcsCard, AcsLink, AcsSpinner, AcsState } from '../AcsPrimitives';
import { acsPaths } from '../routes';
import { coverAction, coverPending, coverReady } from './cover-state';
import { stay } from './types';

export function CourseCoverPanel({ cover, title, stage, draftId, step, canReopen, onPreview }: {
    cover: AcsCourseCover;
    title: string;
    stage: AcsStage;
    draftId: number;
    step: number;
    canReopen: boolean;
    onPreview: (version: string | null) => void;
}) {
    const [confirm, setConfirm] = useState(false);
    const [busy, setBusy] = useState(false);
    const [requestError, setRequestError] = useState('');
    const [failedPreview, setFailedPreview] = useState<string | null>(null);
    const sending = useRef(false);
    const action = coverAction(cover);
    const locked = stage === 'approved' || stage === 'published';
    const preview = coverReady(cover) && cover.previewUrl ? applicationUrl(cover.previewUrl) : null;
    const send = () => {
        if (!action || sending.current) return;
        sending.current = true;
        setBusy(true);
        setConfirm(false);
        setRequestError('');
        router.post(applicationUrl(cover.generateUrl), {
            regenerate: action === 'regenerate',
            ...(action === 'regenerate' && cover.version ? { cover_version: cover.version } : {}),
        }, {
            ...stay,
            onError: (errors) => setRequestError(String(errors.cover ?? Object.values(errors)[0] ?? 'Could not queue the cover.')),
            onFinish: () => { sending.current = false; setBusy(false); },
        });
    };

    return (
        <AcsCard title="Course cover">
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
                    <p><AcsSpinner>{cover.status === 'queued' ? 'Cover queued' : 'Generating cover'}…</AcsSpinner></p>
                ) : cover.status === 'unknown' ? (
                    <AcsState tone="warning">The image provider did not confirm the result. Check AI activity before making another request; no retry was sent.</AcsState>
                ) : cover.status === 'failed' ? (
                    <AcsState tone="warning">{cover.error || 'No cover was generated. Check the image connection before retrying.'}</AcsState>
                ) : cover.status === 'stale' ? (
                    <AcsState tone="warning">The course brief or outline changed. Generate a new cover that matches this version.</AcsState>
                ) : preview ? (
                    <p className="pm-acs-small">Check that the image represents this course before approving it.</p>
                ) : (
                    <p>No cover has been generated for this draft.</p>
                )}
            </div>
            {!cover.enabled && (
                <p>The course image connection is not enabled.{' '}
                    {cover.setupHref ? <AcsLink href={cover.setupHref}>Open Course AI Setup</AcsLink> : 'Ask an administrator to configure it in Course AI Setup.'}
                </p>
            )}
            {cover.enabled && cover.status === 'failed' && cover.setupHref && <p><AcsLink href={cover.setupHref}>Check Course AI Setup</AcsLink></p>}
            {locked && !coverPending(cover) && !preview && (
                <p className="pm-acs-small">
                    {canReopen ? <>Reopen the draft {step !== 5 && <>in <AcsLink href={acsPaths.workspace(draftId, 5)}>Publish &amp; Versions</AcsLink> </>}
                        to add a cover, then review and publish the new version.</> : 'An authorized course editor can reopen this draft to add a cover.'}
                    {' '}The current catalogue version is unchanged.
                </p>
            )}
            {requestError && <AcsState tone="warning" role="alert">{requestError}</AcsState>}
            {action && (
                <AcsActions>
                    <AcsButton disabled={busy} onClick={() => action === 'generate' ? send() : setConfirm(true)}>
                        {busy ? 'Requesting cover…' : action === 'retry' ? 'Retry cover generation' : action === 'regenerate' ? 'Regenerate cover' : 'Generate cover'}
                    </AcsButton>
                </AcsActions>
            )}
            <AcsConfirmDialog open={confirm && !!action} title="Request a new course cover?" confirmLabel="Generate new cover"
                busy={busy} onConfirm={send} onClose={() => setConfirm(false)}>
                <p>This sends a new image request using the course cover budget. The course text and published versions are unchanged.</p>
            </AcsConfirmDialog>
        </AcsCard>
    );
}
