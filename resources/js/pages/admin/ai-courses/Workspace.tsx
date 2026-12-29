import { AcsPage } from '@/components/admin/ai-courses/AcsPage';
import {
    AcsActionsBar,
    AcsStepBar,
    AcsWorkspaceHeader,
} from '@/components/admin/ai-courses/AcsWorkspaceChrome';
import { acsPaths } from '@/components/admin/ai-courses/routes';
import { CourseCoverPanel } from '@/components/admin/ai-courses/workspace/CourseCoverPanel';
import { CourseSourcesPanel } from '@/components/admin/ai-courses/workspace/CourseSourcesPanel';
import { picturePending } from '@/components/admin/ai-courses/workspace/LessonPicturesPanel';
import { coverPending } from '@/components/admin/ai-courses/workspace/cover-state';
import { StepBrief } from '@/components/admin/ai-courses/workspace/StepBrief';
import { StepGenerate } from '@/components/admin/ai-courses/workspace/StepGenerate';
import { StepPlan } from '@/components/admin/ai-courses/workspace/StepPlan';
import { StepPublish } from '@/components/admin/ai-courses/workspace/StepPublish';
import { StepReview } from '@/components/admin/ai-courses/workspace/StepReview';
import type { WorkspaceStepProps } from '@/components/admin/ai-courses/workspace/types';
import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import type { AcsDraft, AcsStep, AcsWorkspaceProps } from '@/types/ai-courses';

const panels = [
    StepBrief,
    StepPlan,
    StepGenerate,
    StepReview,
    StepPublish,
] as const;

/** Copy for the approval-reset warning shown before an edit (an approved prototype fix). */
function resetWarning(draft: AcsDraft): string | null {
    if (draft.stage === 'in_review' || draft.stage === 'approved')
        return `This course is ${draft.stageLabel.toLowerCase()}. Saving changes returns it to Lessons, so it needs review and approval again.`;
    if (draft.stage === 'published')
        return 'This course is published. Saving changes returns the draft to Lessons; the published version stays unchanged until you publish again.';
    return null;
}

export default function Workspace({
    permissions,
    draft,
    step,
    settings,
    connection,
    releases,
    options,
}: AcsWorkspaceProps) {
    const jobActive =
        draft.latestJob?.status === 'queued' ||
        draft.latestJob?.status === 'running';

    const [previewedCover, setPreviewedCover] = useState<string | null>(null);
    // Reload only the draft; a cover job never locks lesson editing or submits another image request.
    const polling = jobActive || coverPending(draft.cover) || draft.lessons.some(picturePending);
    useEffect(() => {
        if (!polling) return;
        const timer = window.setInterval(
            () => router.reload({ only: ['draft'] }),
            3000,
        );
        return () => window.clearInterval(timer);
    }, [polling]);

    const select = (next: AcsStep) => {
        if (next <= draft.progress.maxStep && next !== step)
            router.visit(applicationUrl(acsPaths.workspace(draft.id, next)));
    };
    const props: WorkspaceStepProps = {
        draft,
        permissions,
        settings,
        connection,
        releases,
        options,
        resetWarning: resetWarning(draft),
        jobActive,
        previewedCover,
    };
    const Panel = panels[step - 1] ?? StepBrief;

    return (
        <AcsPage
            title="Course workspace"
            active={acsPaths.workspace(draft.id, step)}
        >
            <AcsWorkspaceHeader
                title={draft.title}
                tier={draft.tier}
                stage={draft.stageLabel}
            />
            <AcsStepBar step={step} progress={draft.progress} onSelect={select} />
            <Panel {...props} />
            {step >= 2 && step !== 5 && <CourseSourcesPanel sources={draft.sources} drafted={draft.lessons.some((lesson) => lesson.content !== null)} />}
            {/* The cover is made from the lesson plan, so it is offered below it, once the plan is ready. */}
            {draft.cover && step >= 2 && step !== 5 && draft.progress.maxStep >= 3 && (
                <CourseCoverPanel cover={draft.cover} title={draft.title} stage={draft.stage}
                    draftId={draft.id} step={step} canReopen={permissions.canEdit && (permissions.canReview || permissions.isAdminView)}
                    planBlocker={draft.progress.maxStep >= 3 ? null : draft.progress.reason ?? 'Finish the lesson plan first.'}
                    onPreview={setPreviewedCover} key={draft.id} />
            )}
            <AcsActionsBar step={step} progress={draft.progress} onSelect={select}>{step === 5 ? '' : undefined}</AcsActionsBar>
        </AcsPage>
    );
}
