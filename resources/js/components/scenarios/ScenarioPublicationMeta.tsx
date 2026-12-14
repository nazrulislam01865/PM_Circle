import { Clock, Timer } from 'lucide-react';
import { formatScenarioCountdown } from './scenarioDeadline';
import { useScenarioRemaining } from './useScenarioDeadline';

const publicationDate = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true,
});

type Publication = { published_at: string; expires_at?: string | null; status: 'published' | 'closed' };

export function ScenarioPublicationMeta({ scenario, detail = false }: { scenario: Publication; detail?: boolean }) {
    const remaining = useScenarioRemaining(scenario.status, scenario.expires_at);
    const published = new Date(scenario.published_at);
    const validDate = Number.isFinite(published.getTime());
    const closed = scenario.status === 'closed' || remaining === 0;
    const deadline = scenario.expires_at ? new Date(scenario.expires_at) : null;
    const validDeadline = deadline && Number.isFinite(deadline.getTime());

    return <div className="pm-scenario-publication-meta">
        <span className="pm-scenario-publication-date"><Clock aria-hidden="true"/>
            <time dateTime={validDate ? published.toISOString() : undefined}>{detail && 'Published on '}{validDate ? publicationDate.format(published) : 'Publication date unavailable'}</time>
        </span>
        {(closed || validDeadline) && <>
            <span className="pm-scenario-meta-separator" aria-hidden="true">·</span>
            {closed ? <span className="pm-scenario-countdown is-closed"><Timer aria-hidden="true"/>Discussion closed</span>
                : <span className="pm-scenario-countdown" role="timer" aria-live="off" title={`Closes on ${publicationDate.format(deadline!)}`}>
                    <Timer aria-hidden="true"/>{remaining === null ? <>Closes on <time dateTime={deadline!.toISOString()}>{publicationDate.format(deadline!)}</time></> : `Closes in: ${formatScenarioCountdown(remaining)}`}
                </span>}
        </>}
    </div>;
}
