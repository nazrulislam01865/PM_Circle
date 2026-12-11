import { applicationUrl } from '@/lib/application-url';
import { Link, router } from '@inertiajs/react';
import { useRef, useState } from 'react';
import { CourseEngagementActions, CourseReviewForm, courseActionError } from './CourseDetail';
import { CourseRatingBreakdown } from './CourseLearnerReviews';
import { demoCourseHref, type DemoCourseDetailData, type OwnCourseReview } from '@/types/learning';

export type LessonCourseEngagementData = {
    saved: boolean;
    recommended: boolean;
    recommendCount: number;
    ratingDistribution: number[];
    ownReview: OwnCourseReview | null;
};

/** All mutations use the existing course-level routes; no lesson ratings are created. */
export function LessonCourseEngagement({course, engagement, detailHref}: {
    course: Pick<DemoCourseDetailData,'slug'|'title'|'rating'|'reviewCount'>;
    engagement: LessonCourseEngagementData; detailHref: string;
}) {
    const lock = useRef(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const {saved, recommended, recommendCount, ratingDistribution, ownReview} = engagement;
    const mutate = (action: 'save' | 'recommendation') => {
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        setError('');
        router.visit(applicationUrl(`${demoCourseHref(course.slug)}/${action}`), {
            method: action === 'save' ? (saved ? 'delete' : 'post') : 'put',
            data: action === 'recommendation' ? {recommended: !recommended} : {},
            preserveScroll: true,
            preserveState: true,
            onError: () => setError('Unable to update the course. Please try again.'),
            onHttpException: response => {setError(courseActionError(response.status)); return false;},
            onNetworkError: () => {setError('Connection failed. Check your connection and try again.'); return false;},
            onFinish: () => {lock.current = false; setBusy(false);},
        });
    };
    return <div className="pm-lesson-course-engagement">
        <CourseEngagementActions course={course} isMember saved={saved} saving={busy} onSave={()=>mutate('save')} recommended={recommended} recommendCount={recommendCount} recommendationBusy={busy} onRecommend={()=>mutate('recommendation')} hideRating/>
        {error && <p className="pm-course-practice-error" role="alert">{error}</p>}
        <CourseRatingBreakdown course={course} distribution={ratingDistribution}/>
        <CourseReviewForm course={course} ownReview={ownReview} compact/>
        <Link className="pm-lesson-link" href={applicationUrl(`${detailHref}#course-reviews`)}>View all course reviews</Link>
    </div>;
}
