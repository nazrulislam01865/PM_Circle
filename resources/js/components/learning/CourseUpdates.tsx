import { Info, Sparkles } from 'lucide-react';
import type { ProgressReasonData } from '@/types/learning';
import { dateLocale, tr } from '@/lib/i18n';
import { CourseLink, newsLine } from './CoursePrototype';

export type CourseNewsData = { version: number; at: string; note: string | null; newLessons: number; updatedLessons: number; removedLessons: number };
export type LessonUpdateData = {
    badge: { kind: 'new' | 'updated'; newSections: string[]; updatedSections: string[] } | null;
    earlier: { count: number; href: string } | null;
};

const day = (value: string) => new Date(value).toLocaleDateString(dateLocale('en-GB'), { day: 'numeric', month: 'long', year: 'numeric' });

/** The word carries the meaning; colour only helps to find it. */
export function UpdateBadge({ kind }: { kind?: 'new' | 'updated' | null }) {
    return kind ? <span className={`co-update-badge is-${kind}`}>{kind === 'new' ? 'New' : 'Updated'}</span> : null;
}

/** On the course page: what changed, and why the progress number may have gone down. */
export function CourseNews({ news, finished }: { news: CourseNewsData; finished: boolean }) {
    const summary = newsLine(news);
    if (!summary && !news.note) return null;
    return <section className="card co-panel co-news" aria-labelledby="course-news-title">
        <h2 id="course-news-title"><Sparkles size={18} aria-hidden="true"/> What’s new</h2>
        <p className="small">{day(news.at)}{summary && ` · ${summary}`}</p>
        {news.note && <p className="co-news-note">{news.note}</p>}
        <p>{finished && news.newLessons > 0 ? 'Lessons you finished still count, and your certificate stays yours. The new lessons are optional extra reading.'
            : !finished && news.removedLessons > 0 ? 'Some lessons left the course. Your notes and highlights from them are kept in Highlights & notes.'
            : 'Lessons you finished still count, and your notes are kept.'}</p>
    </section>;
}

/** Right under a progress bar, so a lower number never looks like lost work. */
export function ProgressReason({ reason, certificate = false }: { reason?: ProgressReasonData | null; certificate?: boolean }) {
    if (!reason) return null;
    const { added, addedAt, removed, finished } = reason;
    return <div className="co-progress-reason" role="note">
        <Info size={16} aria-hidden="true"/>
        <p><strong>Why your progress changed:</strong>{' '}
            {added > 0 && <>{tr(added === 1 ? '{0} new lesson was added to this course on {1}.' : '{0} new lessons were added to this course on {1}.', [added, day(addedAt!)])}{' '}</>}
            {removed > 0 && <>{tr(removed === 1 ? '{0} lesson you finished is no longer in the course.' : '{0} lessons you finished are no longer in the course.', [removed])}{' '}</>}
            {certificate ? 'Your certificate stays yours.'
                : finished === 0 ? 'Your notes from it are kept.'
                : removed > 0 ? 'Your other finished lessons still count, and your notes are kept.'
                : 'You have not lost any work: the lessons you finished still count.'}</p>
    </div>;
}

/** At the top of a lesson that changed, or that has highlights on its earlier text. */
export function LessonUpdateNotice({ update }: { update?: LessonUpdateData | null }) {
    const badge = update?.badge;
    const earlier = update?.earlier;
    if (!badge && !earlier) return null;
    const sections = badge ? badge.newSections.length + badge.updatedSections.length : 0;
    return <section className="co-lesson-update" role="note" aria-label="About this lesson’s update">
        <UpdateBadge kind={badge?.kind ?? 'updated'}/>
        <div>
            <p><strong>{badge?.kind === 'new' ? 'This lesson was added to the course.' : 'This lesson was updated.'}</strong>{' '}
                {badge?.kind !== 'new' && (sections > 0 ? 'The changed sections are marked below. Your notes and progress are kept.' : 'Your notes and progress are kept.')}</p>
            {earlier && <p>{tr(earlier.count === 1 ? '{0} of your highlights or notes belongs to the earlier text.' : '{0} of your highlights and notes belong to the earlier text.', [earlier.count])}{' '}
                <CourseLink to={earlier.href}>See them with the earlier text</CourseLink></p>}
        </div>
    </section>;
}
