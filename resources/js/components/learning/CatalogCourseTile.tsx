import { CourseTierBadge } from '@/components/pm/PlanBadge';
import { tr } from '@/lib/i18n';
import { applicationUrl } from '@/lib/application-url';
import { CourseCoverImage } from './CourseCoverImage';
import { CourseCardSocial } from './CourseCardSocial';
import { CourseSavedMarker } from './CourseSavedMarker';
import { RatingStars } from './RatingStars';
import { Star, Users, LockKeyhole } from 'lucide-react';
import { usePage } from '@inertiajs/react';
import { memberCourseAllowed } from '@/components/dashboard/memberAccess';
import type { DashboardShellData } from '@/types/dashboard';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import type { DemoCourseData } from '@/types/learning';

export function CatalogCourseTile({ course, href, buttonLabel, onRemove, busy }: { course: DemoCourseData; href: string; buttonLabel: string; onRemove?: () => void; busy?: boolean }) {
    const Link = usePrimaryNavigationLink();
    const free = course.accessTier === 'free';
    const { memberShell } = usePage<{ memberShell?: DashboardShellData | null }>().props;
    const locked = !!memberShell && !memberCourseAllowed(memberShell.featureAccess, course.accessTier);
    const duration = course.minutes > 0
        ? course.minutes >= 60 ? course.minutes === 60 ? tr('{0} hr', [1]) : tr('{0} hrs', [Number((course.minutes / 60).toFixed(1))]) : tr('{0} min', [course.minutes])
        : null;

    return <article className="pm-learn-v3-course pm-learn-v3-catalog-card">
        {course.saved && <CourseSavedMarker title={course.title} onRemove={onRemove} busy={busy} />}
        <Link href={applicationUrl(href)} className="pm-learn-v3-course-image" aria-label={`View ${course.title}`}>
            <CourseCoverImage src={course.coverUrl}/>
        </Link>
        <div className="pm-learn-v3-course-body">
            <div className="pm-learn-v3-badges"><span className="pm-learn-v3-meta">{course.level}</span><CourseTierBadge tier={course.accessTier}/>{locked && <span className="pm-learn-v3-meta"><LockKeyhole size={14} aria-hidden="true"/> Locked</span>}</div>
            <h3><Link href={applicationUrl(href)}>{course.title}</Link></h3>
            <p>{course.summary}</p>
            <div className="pm-learn-v3-course-metrics"><span>{course.category}{duration ? ` · ${duration}` : ''}</span>
                <div className="pm-learn-v3-course-social">
                    <a href={applicationUrl(`${href.split('#')[0]}#course-reviews`)} className="pm-course-card-rating-link" aria-label={`View ${course.title} ratings and reviews`} title="View course reviews">
                        {course.rating != null && !!course.reviewCount
                            ? <RatingStars rating={course.rating} showValue size={14}/>
                            : <span className="pm-course-card-unrated" title="No reviews yet"><span className="pm-course-card-metric-long">No reviews yet</span><span className="pm-course-card-metric-compact" aria-hidden="true"><Star size={14}/>–</span></span>}
                    </a>
                    {course.learnerCount != null && <span className="pm-course-card-learners" title={`${course.learnerCount.toLocaleString('en-US')} ${course.learnerCount === 1 ? 'learner' : 'learners'}`} role="img" aria-label={`${course.learnerCount.toLocaleString('en-US')} ${course.learnerCount === 1 ? 'learner' : 'learners'}`}><Users size={14} aria-hidden="true" className="pm-course-card-metric-compact"/><span>{course.learnerCount.toLocaleString('en-US')}</span><span className="pm-course-card-metric-long">{course.learnerCount === 1 ? 'learner' : 'learners'}</span></span>}
                    {course.slug && <CourseCardSocial slug={course.slug} title={course.title} recommendCount={course.recommendCount}/>}
                </div>
            </div>
            <Link href={applicationUrl(href)} className="pm-guide-button is-outline pm-learn-v3-detail-link">{locked ? <><LockKeyhole size={14} aria-hidden="true"/> View course details</> : buttonLabel}</Link>
        </div>
    </article>;
}

