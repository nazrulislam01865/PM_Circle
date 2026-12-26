import { AcsPage } from '@/components/admin/ai-courses/AcsPage';
import {
    AcsActionsBar,
    AcsStepBar,
    AcsWorkspaceHeader,
} from '@/components/admin/ai-courses/AcsWorkspaceChrome';
import { acsPaths } from '@/components/admin/ai-courses/routes';
import { StepBrief } from '@/components/admin/ai-courses/workspace/StepBrief';
import { StepGenerate } from '@/components/admin/ai-courses/workspace/StepGenerate';
import { StepPlan } from '@/components/admin/ai-courses/workspace/StepPlan';
import { StepPublish } from '@/components/admin/ai-courses/workspace/StepPublish';
import { StepReview } from '@/components/admin/ai-courses/workspace/StepReview';
import type { WorkspaceStepProps } from '@/components/admin/ai-courses/workspace/types';
import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import { useEffect } from 'react';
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

    // Poll the draft while its generation job is queued or running.
    useEffect(() => {
        if (!jobActive) return;
        const timer = window.setInterval(
            () => router.reload({ only: ['draft'] }),
            3000,
        );
        return () => window.clearInterval(timer);
    }, [jobActive]);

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
            <AcsActionsBar step={step} progress={draft.progress} onSelect={select} />
        </AcsPage>
    );
}
