import { GenerationProgress, GenerationUsage } from '@/components/admin/ai/GenerationUsage';
import { applicationUrl } from '@/lib/application-url';
import type { AcsDraft, AcsImageVersion, AcsLesson, AcsLessonPicture, AcsLessonVisual } from '@/types/ai-courses';
import { router } from '@inertiajs/react';
import { useState } from 'react';
import { AcsTextarea } from '../AcsField';
import { AcsActions, AcsButton, AcsLink, AcsState, AcsTag } from '../AcsPrimitives';
import { acsUrl } from '../routes';
import { ImageChange, ImageVersions } from './ImageTools';
import { stay } from './types';

export const pictureMaking = (picture?: AcsLessonPicture) => picture?.status === 'queued' || picture?.status === 'running';

export const picturePending = (lesson: AcsLesson) => lesson.pictures.some(pictureMaking);

/** Approve, reject or remove visuals of one lesson. */
export function useVisualDecision(draftId: number, lessonId: number) {
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const decide = (action: 'approve' | 'remove' | 'reject', visuals: AcsLessonVisual[]) => {
        setError('');
        router.post(acsUrl.lessonVisuals(draftId, lessonId), { action, visuals: visuals.map((visual) => visual.id) }, {
            ...stay,
            onStart: () => setBusy(visuals.length > 1 ? 'all' : visuals[0].id),
            onError: (errors) => setError(String(errors.visual ?? Object.values(errors)[0] ?? 'Could not save your decision.')),
            onFinish: () => setBusy(''),
        });
    };
    return { busy, error, decide };
}

/** The pictures of one lesson as soon as they are made: approve, reject, edit, make again or go back. */
export function LessonPicturesPanel({ draft, lesson, canGenerate, canDecide }: { draft: AcsDraft; lesson: AcsLesson; canGenerate: boolean; canDecide: boolean }) {
    const { busy, error, decide } = useVisualDecision(draft.id, lesson.id);
    if (!lesson.pictures.length) return null;
    const open = draft.stage !== 'approved' && draft.stage !== 'published';
    return (
        <section className="pm-acs-pictures" aria-label={`Pictures for ${lesson.title}`}>
            <b>Lesson pictures</b>
            <p className="pm-acs-small">AI chose these. Learners see only the ones you approve. Save open lesson edits before you change one.</p>
            <LessonPicturesOff draft={draft} />
            {error && <AcsState tone="warning" role="alert">{error}</AcsState>}
            {lesson.pictures.map((picture) => {
                const visual = lesson.visuals.find((item) => item.target === picture.target);
                const made = visual?.kind === 'image';
                return (
                    <div className="pm-acs-visual" key={picture.target}>
                        {visual && (
                            <header>
                                <AcsTag tone={visual.approved ? 'green' : 'ink'}>{pictureLabel(picture, visual)}</AcsTag>
                                {made && canDecide && open && (
                                    <span className="pm-acs-visual-tools">
                                        <AcsButton disabled={busy !== '' || pictureMaking(picture)} onClick={() => decide('reject', [visual])}>Reject</AcsButton>
                                        {!visual.approved && <AcsButton variant="primary" disabled={busy !== '' || pictureMaking(picture)} onClick={() => decide('approve', [visual])}>Approve</AcsButton>}
                                    </span>
                                )}
                            </header>
                        )}
                        <LessonPicture picture={picture} draftId={draft.id} lessonId={lesson.id} canGenerate={canGenerate && !!draft.cover?.enabled && open} canRestore={canGenerate && open} />
                    </div>
                );
            })}
        </section>
    );
}

export function pictureLabel(picture: AcsLessonPicture | undefined, visual: AcsLessonVisual): string {
    if (pictureMaking(picture)) return 'Being made';
    if (visual.approved && visual.kind === 'image') return 'Approved';
    if (picture?.status === 'rejected') return 'Rejected';
    return visual.kind === 'picture' ? 'Not generated' : 'Check this';
}

/** Shown where AI chose a picture that cannot be made yet. */
export function LessonPicturesOff({ draft }: { draft: AcsDraft }) {
    if (draft.cover?.enabled) return null;
    return (
        <AcsState tone="warning" role="status">
            Image generation is switched off, so the pictures AI chose are not made.{' '}
            {draft.cover?.setupHref ? <AcsLink href={draft.cover.setupHref}>Open AI settings</AcsLink> : 'Ask an administrator to set it up.'}
        </AcsState>
    );
}

export function LessonPicture({ picture, draftId, lessonId, canGenerate, canRestore, hideImage }: {
    picture: AcsLessonPicture; draftId: number; lessonId: number; canGenerate: boolean; canRestore: boolean; hideImage?: boolean;
}) {
    const [description, setDescription] = useState(picture.description);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const pending = pictureMaking(picture);
    const send = (url: string, data: Record<string, string>, done?: () => void) => {
        setError('');
        router.post(url, { target: picture.target, ...data }, {
            ...stay,
            onStart: () => setBusy(true),
            onSuccess: () => done?.(),
            onError: (errors) => setError(String(errors.picture ?? Object.values(errors)[0] ?? 'Could not change the picture.')),
            onFinish: () => setBusy(false),
        });
    };
    const restore = (version: AcsImageVersion) => send(acsUrl.lessonPictureVersion(draftId, lessonId), { version: version.id });
    return (
        <div className="pm-acs-picture">
            {picture.previewUrl && !hideImage && <img src={applicationUrl(picture.previewUrl)} alt={picture.description} loading="lazy" />}
            <div className="pm-acs-stack">
                {picture.status === 'rejected' && <p className="pm-acs-small">Learners will not see this picture. Make a new one, or go back to a version you had.</p>}
                {pending && <GenerationProgress title={picture.status === 'queued' ? 'Picture queued' : 'Generating picture'} queued={picture.status === 'queued'} usage={picture.usage} />}
                {(error || picture.error) && <AcsState tone="warning" role="alert">{error || picture.error}</AcsState>}
                {!pending && picture.status !== 'unknown' && canGenerate && (
                    <ImageChange name={picture.target} canEdit={!!picture.previewUrl} busy={busy}
                        onEdit={(change, done) => send(acsUrl.lessonPicture(draftId, lessonId), { change }, done)}>
                        <AcsTextarea label="What the picture shows" name={`picture-${picture.target}`} maxLength={300} value={description}
                            disabled={busy} onChange={(event) => setDescription(event.target.value)} />
                        <AcsActions>
                            <AcsButton variant="primary" disabled={busy || !description.trim()} onClick={() => send(acsUrl.lessonPicture(draftId, lessonId), { description: description.trim() })}>
                                {busy ? 'Requesting…' : picture.versions.length ? 'Regenerate picture' : 'Generate picture'}
                            </AcsButton>
                        </AcsActions>
                    </ImageChange>
                )}
                {!pending && <ImageVersions versions={picture.versions} label="this picture" busy={busy} canUse={canRestore} onUse={restore} />}
                {!pending && <GenerationUsage usage={picture.usage} />}
            </div>
        </div>
    );
}
