import { Formatted } from '@/components/learning/Formatted';
import { LessonFormatField } from '@/components/admin/learning/LessonFormatField';
import { LessonFormattedText } from '@/components/learning/LessonFormattedText';
import type {
    AcsCourseDetails,
    AcsDraft,
    AcsFormOptions,
} from '@/types/ai-courses';
import { router, useForm } from '@inertiajs/react';
import { Fragment, useState, type FormEvent } from 'react';
import { AcsRichText, AcsFieldset, AcsForm, } from '../AcsField';
import { AcsApprovalWarning } from '../AcsLessonEditor';
import { AcsFieldError, AcsPairRows } from '../AcsLessonExtras';
import {
    AcsActions,
    AcsButton,
    AcsCard,
    AcsState,
    AcsTag,
} from '../AcsPrimitives';
import { AcsTagInput } from '../AcsTagInput';
import { acsUrl } from '../routes';
import { stay } from './types';

const blank = (
    <p className="pm-acs-small">
        Not written yet. Publishing uses the reviewed lessons to fill it.
    </p>
);

/** What the course page will show, for reviewers. */
export function CourseDetailsPreview({
    details,
    tags,
}: {
    details: AcsCourseDetails;
    tags: string[];
}) {
    return (
        <details className="pm-acs-editor">
            <summary>Course page details and course Q&amp;A</summary>
            <div className="pm-acs-preview">
                <h3>About this course</h3>
                {details.overview ? (
                    <LessonFormattedText text={details.overview} />
                ) : (
                    blank
                )}
                <h3>Tags</h3>
                {tags.length ? (
                    <div className="pm-acs-taglist">
                        {tags.map((tag) => (
                            <AcsTag key={tag}>{tag}</AcsTag>
                        ))}
                    </div>
                ) : (
                    blank
                )}
                <h3>Course Q&amp;A</h3>
                {details.faq.length
                    ? details.faq.map((row, index) => (
                          <Fragment key={index}>
                              <h4>{row.question}</h4>
                              <div><Formatted text={row.answer}/></div>
                          </Fragment>
                      ))
                    : blank}
                <h3>Module summaries</h3>
                {details.modules.map((row) => (
                    <Fragment key={row.module}>
                        <h4>{row.module}</h4>
                        {row.summary ? <div><Formatted text={row.summary}/></div> : blank}
                    </Fragment>
                ))}
                {details.note && (
                    <>
                        <h3>Course note</h3>
                        <div><Formatted text={details.note}/></div>
                    </>
                )}
            </div>
        </details>
    );
}

/** Editable course-level text: the fields of the course library that belong to the whole course. */
function DetailsForm({
    draft,
    options,
    resetWarning,
}: {
    draft: AcsDraft;
    options: AcsFormOptions;
    resetWarning: string | null;
}) {
    const form = useForm({
        overview: draft.details.overview,
        note: draft.details.note,
        tags: draft.brief.tags,
        faq: draft.details.faq.map((row) => ({ ...row })) as Record<
            'question' | 'answer',
            string
        >[],
        modules: draft.details.modules.map((row) => ({ ...row })),
    });
    const [uploading, setUploading] = useState(false);
    const error = (key: string) =>
        (form.errors as Record<string, string | undefined>)[key];
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.put(acsUrl.details(draft.id), stay);
    }
    return (
        <AcsForm onSubmit={submit}>
            {resetWarning && (
                <AcsApprovalWarning>{resetWarning}</AcsApprovalWarning>
            )}
            <LessonFormatField
                label="About this course"
                mediaScope="public"
                value={form.data.overview}
                rows={6}
                maxLength={10000}
                error={error('details')}
                onUploadBusyChange={(_, busy) => setUploading(busy)}
                onChange={(next) => form.setData('overview', next)}
            />
            <AcsTagInput
                label="Tags"
                hint="Press Enter or comma after each tag."
                value={form.data.tags}
                suggestions={options.tags}
                error={error('tags')}
                onChange={(tags) => form.setData('tags', tags)}
            />
            <AcsPairRows
                legend="Course Q&A"
                rowLegend="Question"
                rows={form.data.faq}
                fields={[
                    ['question', 'Question', 500],
                    ['answer', 'Answer', 2000],
                ]}
                errorKey="faq"
                max={20}
                addLabel="Add question"
                removeLabel="Remove question"
                empty={{ question: '', answer: '' }}
                error={error}
                onChange={(rows) => form.setData('faq', rows)}
            />
            {form.data.modules.length > 0 && (
                <AcsFieldset legend="Module summaries">
                    {form.data.modules.map((row, index) => (
                        <AcsRichText
                            key={row.module}
                            label={row.module}
                            name={`module${index}`}
                            rows={2}
                            maxLength={2000}
                            value={row.summary}
                            onChange={(event) =>
                                form.setData(
                                    'modules',
                                    form.data.modules.map((item, j) =>
                                        j === index
                                            ? {
                                                  ...item,
                                                  summary: event.target.value,
                                              }
                                            : item,
                                    ),
                                )
                            }
                        />
                    ))}
                </AcsFieldset>
            )}
            <AcsRichText
                label="Course note (optional)"
                name="note"
                maxLength={2000}
                value={form.data.note}
                onChange={(event) => form.setData('note', event.target.value)}
            />
            <AcsFieldError message={form.hasErrors ? 'Nothing was saved. Check the marked fields.' : undefined} />
            <AcsActions>
                <AcsButton
                    type="submit"
                    variant="primary"
                    disabled={form.processing || uploading}
                >
                    Save course page details
                </AcsButton>
            </AcsActions>
        </AcsForm>
    );
}

export function CourseDetailsCard({
    draft,
    options,
    resetWarning,
    canEdit,
    canGenerate,
    jobActive,
}: {
    draft: AcsDraft;
    options: AcsFormOptions;
    resetWarning: string | null;
    canEdit: boolean;
    canGenerate: boolean;
    jobActive: boolean;
}) {
    const [busy, setBusy] = useState(false);
    const { missing } = draft.details;
    if (!draft.lessons.length) return null;
    const open = ['draft', 'outline', 'lessons'].includes(draft.stage);
    return (
        <AcsCard title="Course page details">
            <p>
                What learners read before they enrol: the description, tags,
                course Q&amp;A and module summaries.
            </p>
            {missing.length ? (
                <AcsState tone="warning">
                    <b>Still blank:</b> {missing.join(', ')}.
                </AcsState>
            ) : (
                <AcsState tone="success">Every field is filled.</AcsState>
            )}
            {canGenerate && open && missing.length > 0 && (
                <AcsActions>
                    <AcsButton
                        disabled={busy || jobActive}
                        onClick={() =>
                            router.post(
                                acsUrl.details(draft.id),
                                {},
                                {
                                    ...stay,
                                    onStart: () => setBusy(true),
                                    onFinish: () => setBusy(false),
                                },
                            )
                        }
                    >
                        Write missing details with AI
                    </AcsButton>
                </AcsActions>
            )}
            {canEdit ? (
                <details className="pm-acs-editor">
                    <summary>Edit course page details</summary>
                    <DetailsForm
                        key={JSON.stringify([draft.details, draft.brief.tags])}
                        draft={draft}
                        options={options}
                        resetWarning={resetWarning}
                    />
                </details>
            ) : (
                <CourseDetailsPreview
                    details={draft.details}
                    tags={draft.brief.tags}
                />
            )}
        </AcsCard>
    );
}
