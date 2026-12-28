import type { AcsJob } from '@/types/ai-courses';
import {
    AcsActions,
    AcsButton,
    AcsLink,
    AcsSpinner,
    AcsState,
    type AcsTone,
} from './AcsPrimitives';

const tone = (job: AcsJob): AcsTone =>
    job.status === 'completed'
        ? 'success'
        : job.status === 'queued' || job.status === 'running'
          ? 'neutral'
          : 'error';

/**
 * Latest generation job for a draft:
 * "Job AC-{id} · {name} · {status} · Attempt {n} · Estimate {units} tokens · Actual API tokens: {n}".
 * Completed is green; queued/running is neutral; every other status uses the error style.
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
            <AcsState tone={tone(job)} role="status">
                {active && (
                    <>
                        <AcsSpinner>
                            <b>
                                {job.status === 'queued'
                                    ? 'Waiting for the queue worker…'
                                    : job.step === 'outline'
                                      ? 'Generating the lesson plan…'
                                      : 'Generating lesson drafts…'}
                            </b>
                        </AcsSpinner>
                        <br />
                    </>
                )}
                Job {job.label} · {job.name} · {job.statusLabel} · Attempt{' '}
                {job.attempts} · Estimate {job.estimateTokens.toLocaleString()}{' '}
                tokens · Actual API tokens: {job.actualTokens.toLocaleString()}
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
