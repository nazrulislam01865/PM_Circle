import { LessonFormatField } from '@/components/admin/learning/LessonFormatField';
import type { AcsLesson } from '@/types/ai-courses';
import { router } from '@inertiajs/react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { AcsRichText, AcsForm, AcsInput, AcsTextarea } from '../AcsField';
import { AcsActions, AcsButton, AcsState } from '../AcsPrimitives';
import { acsSectionPayload, type AcsSectionChange } from '../acsLessonPayload';
import { acsUrl } from '../routes';
import { stay } from './types';

/** A reading block by its index, or one of the single parts of the reading. */
export type SectionKey = number | 'readingHeading' | 'takeaways' | 'example' | 'whenToApply';

/** The heading of one part of the reading, with its Edit buttons. */
export function SectionHead({ name, children, onEdit, onAi }: { name: string; children: ReactNode; onEdit?: () => void; onAi?: () => void }) {
    return (
        <div className="pm-acs-section-head">
            {children}
            {onEdit && <button type="button" className="pm-acs-link" aria-label={`Edit ${name}`} onClick={onEdit}>Edit</button>}
            {onAi && <button type="button" className="pm-acs-link" aria-label={`Edit ${name} with AI`} onClick={onAi}>Edit with AI</button>}
        </div>
    );
}

/** Edits one part of a lesson in the place where it is read. The rest of the lesson is saved unchanged. */
export function SectionEditor({ draftId, lesson, section, warning, onClose }: {
    draftId: number;
    lesson: AcsLesson;
    section: SectionKey;
    warning?: string | null;
    onClose: () => void;
}) {
    const content = lesson.content!;
    const block = typeof section === 'number' ? content.blocks[section] : null;
    const [title, setTitle] = useState(block?.title ?? '');
    const [text, setText] = useState(() => block ? block.text
        : section === 'takeaways' ? content.takeaways.join('\n')
        : section === 'example' ? content.example ?? ''
        : section === 'whenToApply' ? content.whenToApply ?? '' : content.readingHeading ?? '');
    const [busy, setBusy] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');

    const save = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
        if (block ? !title.trim() || !text.trim() : section === 'takeaways' && !lines.length) {
            setError(block ? 'Enter a heading and the reading text.' : 'Enter at least one takeaway.');
            return;
        }
        const change: AcsSectionChange = block
            ? { blocks: content.blocks.map((item, index) => index === section ? { title, text } : item) }
            : section === 'takeaways' ? { takeaways: lines } : { [section]: text };
        router.put(acsUrl.lessonContent(draftId, lesson.id), acsSectionPayload(content, change), {
            ...stay,
            onStart: () => { setBusy(true); setError(''); },
            onSuccess: onClose,
            onError: (errors) => setError(String(Object.values(errors)[0] ?? 'Could not save your change.')),
            onFinish: () => setBusy(false),
        });
    };

    return (
        <AcsForm className="pm-acs-inline-edit" onSubmit={save}>
            {block ? (
                <>
                    <AcsInput label="Heading" name="sectionTitle" maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} />
                    <LessonFormatField label="Reading text" value={text} rows={8} maxLength={6000} uploadUrl={`/admin/learning/ai-courses/${draftId}/media`}
                        onUploadBusyChange={(_, value) => setUploading(value)} onChange={setText} />
                </>
            ) : section === 'readingHeading' ? (
                <AcsInput label="Reading heading" name="readingHeading" maxLength={200} value={text} onChange={(event) => setText(event.target.value)} />
            ) : section !== 'takeaways' ? (
                <AcsRichText label={section === 'example' ? 'Example' : 'When to apply'} rows={6} value={text} maxLength={section === 'example' ? 2600 : 1600}
                    onChange={(event) => setText(event.target.value)} />
            ) : (
                <AcsTextarea name="takeaways" rows={6} value={text} onChange={(event) => setText(event.target.value)} maxLength={6000} label="Key takeaways (one per line)" />
            )}
            {warning && <p className="pm-acs-small">{warning}</p>}
            {error && <AcsState tone="error" role="alert">{error}</AcsState>}
            <AcsActions>
                <AcsButton disabled={busy} onClick={onClose}>Cancel</AcsButton>
                <AcsButton type="submit" variant="primary" disabled={busy || uploading}>{busy ? 'Saving…' : 'Save'}</AcsButton>
            </AcsActions>
        </AcsForm>
    );
}
