import { AcsPage } from '@/components/admin/ai-courses/AcsPage';
import {
    AcsActionsBar,
    AcsStepBar,
    AcsUsageBar,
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
import { UpdateBanner } from '@/components/admin/ai-courses/workspace/UpdateBanner';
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
    if (draft.stage === 'published')
        return 'Learners keep seeing the published version until you publish this update. Only what you change needs approval again.';
    if (draft.stage === 'approved')
        return 'This course is approved. After a change, check that part and approve the course again.';
    if (draft.stage === 'in_review')
        return draft.update
            ? 'Learners keep seeing the published version until you publish this update.'
            : 'This course is in review. Saving changes returns it to Lessons, so it needs review and approval again.';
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
    // The cover is made from the lesson plan, so it is offered below it, once the plan is ready. Review shows it as one of its steps.
    const coverPanel = draft.cover && step >= 2 && step !== 5 && draft.progress.maxStep >= 3 && (
        <CourseCoverPanel cover={draft.cover} title={draft.title} live={!!draft.update?.live}
            draftId={draft.id}
            planBlocker={draft.progress.maxStep >= 3 ? null : draft.progress.reason ?? 'Finish the lesson plan first.'}
            onPreview={setPreviewedCover} key={draft.id} />
    );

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
            <UpdateBanner draft={draft} step={step} permissions={permissions} />
            <AcsUsageBar usage={draft.aiUsage} />
            <AcsStepBar step={step} progress={draft.progress} onSelect={select} />
            <Panel {...props} coverPanel={step === 4 ? coverPanel : undefined} />
            {step >= 2 && step !== 5 && <CourseSourcesPanel sources={draft.sources} drafted={draft.lessons.some((lesson) => lesson.content !== null)} />}
            {step !== 4 && coverPanel}
            <AcsActionsBar step={step} progress={draft.progress} onSelect={select}>{step === 5 ? '' : undefined}</AcsActionsBar>
        </AcsPage>
    );
}
