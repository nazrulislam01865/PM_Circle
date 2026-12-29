import { useEffect, useState } from 'react';
import type { AcsJob } from '@/types/ai-courses';
import {
    AcsActions,
    AcsButton,
    AcsLink,
    AcsSpinner,
    AcsState,
} from './AcsPrimitives';
import { GenerationUsage } from '@/components/admin/ai/GenerationUsage';
import { jobProgress } from './acsJobProgress';

/** Live progress of the queued or running job. The page reloads the job every few seconds. */
function JobProgress({ job }: { job: AcsJob }) {
    const step = `${job.status}-${job.progress?.done}-${job.progress?.elapsed}`;
    const [waited, setWaited] = useState(0);
    useEffect(() => {
        const start = Date.now();
        setWaited(0);
        const timer = window.setInterval(
            () => setWaited((Date.now() - start) / 1000),
            1000,
        );
        return () => window.clearInterval(timer);
    }, [step]);
    const { percent, title, detail } = jobProgress(job, waited);
    return (
        <div className="pm-acs-progress">
            <div className="pm-acs-progress-head">
                <b role="status">
                    <AcsSpinner>{title}</AcsSpinner>
                </b>
                <span>About {percent}%</span>
            </div>
            <progress max={100} value={percent} aria-label={title}>
                {percent}%
            </progress>
            <p>{detail}</p>
            <GenerationUsage usage={job.usage} active />
            <p className="pm-acs-small">
                You can leave this page. Generation continues in the background.
            </p>
        </div>
    );
}

/**
 * Latest generation job for a draft. An active job shows a progress bar; a finished one shows its
 * result, with the technical numbers one tap away.
 */
export function AcsJobBanner({
    job,
    canRetry,
    onRetry,
    busy = false,
}: {
    job: AcsJob | null;
    canRetry: boolean;
    onRetry: () => void;
    busy?: boolean;
}) {
    if (!job)
        return (
            <p className="pm-acs-small">
                No generation job run for this draft yet.
            </p>
        );
    const active = job.status === 'queued' || job.status === 'running';
    return (
        <>
            {active ? (
                <JobProgress job={job} />
            ) : (
                <AcsState
                    tone={job.status === 'completed' ? 'success' : 'error'}
                    role="status"
                >
                    <b>
                        {job.name} · {job.statusLabel}
                    </b>
                    {job.reason && (
                        <>
                            <br />
                            {job.reason}
                            {job.setupHref && (
                                <>
                                    {' '}
                                    <AcsLink href={job.setupHref}>
                                        Open course generation settings
                                    </AcsLink>
                                </>
                            )}
                        </>
                    )}
                </AcsState>
            )}
            {!active && <GenerationUsage usage={job.usage} />}
            <details className="pm-acs-jobinfo">
                <summary>Job details</summary>
                <p className="pm-acs-small">
                    Job {job.label} · {job.name} · {job.statusLabel} · Attempt{' '}
                    {job.attempts} · Estimate{' '}
                    {job.estimateTokens.toLocaleString()} tokens · Actual API
                    tokens: {job.actualTokens.toLocaleString()}
                </p>
            </details>
            {canRetry && job.canRetry && (
                <AcsActions>
                    <AcsButton disabled={busy} onClick={onRetry}>
                        Retry same job
                    </AcsButton>
                </AcsActions>
            )}
        </>
    );
}
