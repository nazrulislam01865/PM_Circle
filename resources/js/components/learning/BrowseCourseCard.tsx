import { CourseTierBadge } from '@/components/pm/PlanBadge';
import { tr } from '@/lib/i18n';
import { applicationUrl } from '@/lib/application-url';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import type { DemoCourseData } from '@/types/learning';
import { ArrowRight, Bookmark, BookOpen, Clock3, Star, ThumbsUp } from 'lucide-react';
import { CourseCoverImage } from './CourseCoverImage';

type BookmarkControl = {
    onToggle: () => void;
    disabled: boolean;
    pending: boolean;
    error?: string;
} | { signInHref: string } | null;

type BrowseCourseCardProps = {
    course: DemoCourseData;
    href: string;
    included: boolean;
    locked: boolean;
    bookmark: BookmarkControl;
    detailsLabel?: string;
};

/** Shared public homepage and Browse Courses presentation. Saved-course tiles remain separate. */
export function BrowseCourseCard({ course, href, included, locked, bookmark, detailsLabel = 'View Details' }: BrowseCourseCardProps) {
    const Link = usePrimaryNavigationLink();
    const detailsHref = applicationUrl(href);
    const free = course.accessTier === 'free';
    const reviews = course.reviewCount ?? 0;
    const likes = course.recommendCount ?? 0;
    const rated = reviews > 0 && course.rating != null && Number.isFinite(course.rating);
    const lessonCount = course.lessonCount;
    const duration = course.minutes > 0
        ? course.minutes >= 60 ? course.minutes === 60 ? tr('{0} hr', [1]) : tr('{0} hrs', [Number((course.minutes / 60).toFixed(1))]) : tr('{0} min', [course.minutes])
        : 'Self-paced';
    const accessLabel = free ? (locked ? 'Free / Locked' : 'Free') : included ? 'Premium / Included' : locked ? 'Premium / Locked' : 'Premium';
    const bookmarkLabel = `${course.saved ? 'Remove saved course' : 'Save course'}: ${course.title}`;
    const bookmarkIcon = <Bookmark fill={course.saved ? 'currentColor' : 'none'} aria-hidden="true" />;

    return <article className="pm-learn-v3-course pm-browse-course-card">
        <div className="pm-browse-course-cover">
            <Link href={detailsHref} className="pm-learn-v3-course-image" aria-label={`View ${course.title}`}>
                <CourseCoverImage src={course.coverUrl}/>
            </Link>
            <span className="pm-browse-course-badge"><CourseTierBadge tier={course.accessTier}/></span>
            {bookmark && ('onToggle' in bookmark
                ? <button type="button" className="pm-browse-course-bookmark" aria-label={bookmarkLabel} title={bookmarkLabel} aria-pressed={course.saved} aria-busy={bookmark.pending} disabled={bookmark.disabled} onClick={bookmark.onToggle}>{bookmarkIcon}</button>
                : <Link href={applicationUrl(bookmark.signInHref)} className="pm-browse-course-bookmark" aria-label={`Sign in to save ${course.title}`} title="Sign in to save course">{bookmarkIcon}</Link>)}
        </div>
        <div className="pm-browse-course-body">
            <div className="pm-browse-course-copy">
                <div className="pm-browse-course-tags">
                    {course.level && <span className="pm-browse-course-tag" title={course.level}>{course.level}</span>}
                    {course.category && <span className="pm-browse-course-tag is-category" title={course.category}>{course.category}</span>}
                </div>
                <h3><Link href={detailsHref} title={course.title}>{course.title}</Link></h3>
                <p>{course.summary}</p>
            </div>
            <div className="pm-browse-course-metrics" aria-label="Study information">
                <span><Clock3 aria-hidden="true"/>{duration}</span>
                <span><BookOpen aria-hidden="true"/>{lessonCount == null ? 'Lessons unavailable' : `${lessonCount.toLocaleString('en-US')} ${lessonCount === 1 ? 'lesson' : 'lessons'}`}</span>
            </div>
            <div className="pm-browse-course-metrics" aria-label="Course activity">
                <a href={applicationUrl(`${href.split('#')[0]}#course-reviews`)} className="pm-browse-course-rating" aria-label={rated ? `${course.rating} out of 5, ${reviews} ${reviews === 1 ? 'rating' : 'ratings'}. View reviews for ${course.title}` : `No ratings yet. View reviews for ${course.title}`}>
                    <Star className="pm-browse-course-star" fill={rated ? 'currentColor' : 'none'} aria-hidden="true"/>
                    {rated ? <><strong>{course.rating!.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}</strong> ({reviews.toLocaleString('en-US')} {reviews === 1 ? 'rating' : 'ratings'})</> : <span>No ratings yet</span>}
                </a>
                <span role="img" aria-label={`${likes} ${likes === 1 ? 'like' : 'likes'}`}><ThumbsUp aria-hidden="true"/><strong>{likes.toLocaleString('en-US')}</strong></span>
            </div>
            <div className="pm-browse-course-footer">
                <span className={`pm-browse-course-access${free && !locked ? ' is-free' : ''}`}>{accessLabel}</span>
                <Link href={detailsHref} className="pm-guide-button pm-browse-course-details">{detailsLabel}<ArrowRight aria-hidden="true"/></Link>
                {bookmark && 'onToggle' in bookmark && bookmark.error && <p className="pm-browse-course-error" role="alert">{bookmark.error}</p>}
            </div>
        </div>
    </article>;
}
