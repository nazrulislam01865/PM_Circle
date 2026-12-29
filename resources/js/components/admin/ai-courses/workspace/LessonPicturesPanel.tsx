import { GenerationProgress, GenerationUsage } from '@/components/admin/ai/GenerationUsage';
import { applicationUrl } from '@/lib/application-url';
import type { AcsDraft, AcsLesson, AcsLessonPicture } from '@/types/ai-courses';
import { router } from '@inertiajs/react';
import { useState } from 'react';
import { AcsTextarea } from '../AcsField';
import { AcsActions, AcsButton, AcsLink, AcsState } from '../AcsPrimitives';
import { acsUrl } from '../routes';
import { stay } from './types';

export const picturePending = (lesson: AcsLesson) =>
    lesson.pictures.some((picture) => picture.status === 'queued' || picture.status === 'running');

/** Pictures AI suggested for a lesson: change the description, then generate or regenerate each one. */
export function LessonPicturesPanel({ draft, lesson, canGenerate }: { draft: AcsDraft; lesson: AcsLesson; canGenerate: boolean }) {
    if (!lesson.pictures.length) return null;
    return (
        <section className="pm-acs-pictures" aria-label={`Pictures for ${lesson.title}`}>
            <b>Lesson pictures</b>
            <p className="pm-acs-small">
                AI chose these and makes them by itself. Each one is a paid image request, and you approve or remove it in
                Review &amp; preview. Save open lesson edits before you regenerate one.
            </p>
            <LessonPicturesOff draft={draft} />
            {lesson.pictures.map((picture) => (
                <LessonPicture key={picture.target} picture={picture} draftId={draft.id} lessonId={lesson.id}
                    canGenerate={canGenerate && !!draft.cover?.enabled && draft.stage !== 'approved' && draft.stage !== 'published'} />
            ))}
        </section>
    );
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

export function LessonPicture({ picture, draftId, lessonId, canGenerate, hideImage }: { picture: AcsLessonPicture; draftId: number; lessonId: number; canGenerate: boolean; hideImage?: boolean }) {
    const [description, setDescription] = useState(picture.description);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const pending = picture.status === 'queued' || picture.status === 'running';
    const generate = () => {
        setError('');
        router.post(acsUrl.lessonPicture(draftId, lessonId), { target: picture.target, description: description.trim() }, {
            ...stay,
            onStart: () => setBusy(true),
            onError: (errors) => setError(String(errors.picture ?? Object.values(errors)[0] ?? 'Could not request the picture.')),
            onFinish: () => setBusy(false),
        });
    };
    return (
        <div className="pm-acs-picture">
            {picture.previewUrl && !hideImage && <img src={applicationUrl(picture.previewUrl)} alt={picture.description} loading="lazy" />}
            <div className="pm-acs-stack">
                <AcsTextarea label="What the picture shows" name={`picture-${picture.target}`} maxLength={300} value={description}
                    disabled={busy || pending} onChange={(event) => setDescription(event.target.value)} />
                {!pending && <GenerationUsage usage={picture.usage} />}
                {pending && <GenerationProgress title={picture.status === 'queued' ? 'Picture queued' : 'Generating picture'} queued={picture.status === 'queued'} usage={picture.usage} />}
                {(error || picture.error) && <AcsState tone="warning" role="alert">{error || picture.error}</AcsState>}
                {!pending && picture.status !== 'unknown' && (
                    <AcsActions>
                        <AcsButton variant={picture.previewUrl ? 'outline' : 'primary'} disabled={!canGenerate || busy || !description.trim()} onClick={generate}>
                            {busy ? 'Requesting…' : picture.previewUrl ? 'Regenerate picture' : 'Generate picture'}
                        </AcsButton>
                    </AcsActions>
                )}
            </div>
        </div>
    );
}
