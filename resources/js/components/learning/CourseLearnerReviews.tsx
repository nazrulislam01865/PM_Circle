import { Star } from 'lucide-react';
import type { CourseReview, DemoCourseDetailData } from '@/types/learning';
import { RatingStars } from './RatingStars';

const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export function CourseLearnerReviews({ course, reviews, distribution, hasMore }: {
    course: DemoCourseDetailData; reviews: CourseReview[]; distribution: number[]; hasMore: boolean;
}) {
    return <div className="pm-course-reviews-layout">
        {!!course.reviewCount && <CourseRatingBreakdown course={course} distribution={distribution}/>}
        <div className="pm-course-review-list">
            {reviews.map(review => <article className="pm-course-review-entry" key={review.id}>
                <div className="pm-course-review-author"><span className="pm-course-review-avatar" aria-hidden="true">{Array.from(review.initials)[0]}</span><strong>{review.initials}</strong></div>
                <div className="pm-course-review-content">
                    <h3>Course: {course.title}</h3>
                    <div className="pm-course-review-entry-meta">
                        <span className="pm-course-review-five-stars" role="img" aria-label={`${review.rating} out of 5 stars`}>
                            {[1, 2, 3, 4, 5].map(value => <Star key={value} size={16} fill={value <= review.rating ? 'currentColor' : 'none'} aria-hidden="true"/>)}
                        </span>
                        <strong>{review.rating.toFixed(1)}</strong>
                        {review.reviewedOn && <><span aria-hidden="true">·</span><time dateTime={review.reviewedOn}>Reviewed on {dateFormat.format(new Date(`${review.reviewedOn}T00:00:00Z`))}</time></>}
                    </div>
                    <p>{review.body}</p>
                </div>
            </article>)}
            {!reviews.length && <p>No written reviews are available for this course yet.</p>}
            {hasMore && <p className="pm-course-detail-meta">Showing the latest 10 written reviews.</p>}
        </div>
    </div>;
}

/** Shared aggregate rating and distribution for the details page and lesson card. */
export function CourseRatingBreakdown({course,distribution}:{course:Pick<DemoCourseDetailData,'rating'|'reviewCount'>;distribution:number[]}) {
    const total = course.reviewCount ?? 0;
    return <div className="pm-course-review-breakdown" aria-label="Rating distribution">
            <div className="pm-course-review-average"><RatingStars rating={course.rating ?? null} size={22}/></div>
            <p className="pm-course-detail-meta">{total} {total === 1 ? 'review' : 'reviews'} for this course</p>
            <div className="pm-course-review-distribution">
                {[5, 4, 3, 2, 1].map(stars => {
                    const count = distribution[stars - 1] ?? 0;
                    const percentage = total > 0 ? Math.min(100, count / total * 100) : 0;
                    return <div className="pm-course-review-distribution-row" key={stars}>
                        <span>{stars} {stars === 1 ? 'star' : 'stars'}</span>
                        <span className="pm-course-review-track" aria-hidden="true"><span style={{width: `${percentage}%`}}/></span>
                        <span aria-label={`${count} ratings, ${percentage.toFixed(2)} percent`}>{percentage.toFixed(2)}%</span>
                    </div>;
                })}
            </div>
        </div>;
}
