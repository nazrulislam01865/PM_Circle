import { useSyncExternalStore } from 'react';
import { LoaderCircle } from 'lucide-react';
import { currentActivity, subscribeActivity } from '@/lib/activity';

/** One status for every upload and save, on member, public and admin pages. */
export function ActivityLoader() {
    const activity = useSyncExternalStore(subscribeActivity, currentActivity, () => null);
    const sending = activity?.kind === 'upload' && activity.percent !== null && activity.percent < 100;
    return <div className="pm-activity" role="status" aria-live="polite" data-active={activity ? '' : undefined}>
        {activity && <span className="pm-activity-pill">
            <LoaderCircle className="pm-activity-spin" aria-hidden="true"/>
            <span>{activity.kind === 'upload' ? (activity.percent === 100 ? 'Finishing upload…' : 'Uploading…') : activity.kind === 'delete' ? 'Deleting…' : activity.kind === 'work' ? 'Please wait…' : 'Saving…'}</span>
            {/* The number is not announced on every step. */}
            {sending && <b aria-hidden="true">{activity.percent}%</b>}
            {sending && <i aria-hidden="true" style={{ inlineSize: `${activity.percent}%` }}/>}
        </span>}
    </div>;
}
