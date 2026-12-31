import { Link } from '@inertiajs/react';
import { GitCompare, History } from 'lucide-react';
import { applicationUrl } from '@/lib/application-url';
import { count } from './types';

export type LiveCourseUpdate = {
    version: number; live: boolean; learners: number; changes: number;
    /** Lessons saved in the update that learners do not have yet. */
    newLessons: string[]; reviewHref: string; historyHref: string;
};

/** Top of the course editor when the course is published: edits here wait for "Review and publish". */
export function LiveCourseBanner({ update, canPublish }: { update: LiveCourseUpdate; canPublish: boolean }) {
    return <section className="pm-admin-panel pm-live-course-banner" aria-label="Published version">
        <div role="status">
            <strong>{update.live ? `Learners see version ${update.version}.` : `Version ${update.version} is not published now.`} {update.changes > 0 ? `You have ${count(update.changes, 'unpublished change')}.` : 'There are no unpublished changes.'}</strong>
            <span>{update.changes > 0 ? 'Save your latest edits, compare everything with the live course, then publish it together.' : `Edit and save as often as you like. ${count(update.learners, 'learner')} will see nothing until you publish the update.`}</span>
        </div>
        <div className="pm-course-admin-footer-actions">
            <Link className="pm-admin-button" href={applicationUrl(update.historyHref)}><History size={17} aria-hidden="true"/> History</Link>
            {update.changes > 0 && <Link className="pm-admin-button pm-admin-button-primary" href={applicationUrl(update.reviewHref)}><GitCompare size={17} aria-hidden="true"/> {canPublish ? 'Review and publish' : 'Review changes'}</Link>}
        </div>
    </section>;
}
