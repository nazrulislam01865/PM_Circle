import { router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, Star, ThumbsUp, Trash2 } from 'lucide-react';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CommentEngagementActions } from '@/components/community/CommentEngagementActions';
import { CommentMentionText } from '@/components/community/CommentMentionText';
import { CompactTextCommentEntry } from '@/components/community/CompactTextCommentEntry';
import { ReactionPicker } from '@/components/home/HomeEngagement';
import { Avatar } from '@/components/pm/Avatar';
import { applicationUrl } from '@/lib/application-url';
import type { CourseReview, CourseReviewReply, DemoCourseDetailData } from '@/types/learning';

const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const formatDate = (value: string) => dateFormat.format(new Date(`${value}T00:00:00Z`));
const signIn = () => router.visit(applicationUrl('/login'));

function ReviewConversation({ course, review, canRead, collapsed = false }: { course: DemoCourseDetailData; review: CourseReview; canRead: boolean; collapsed?: boolean }) {
    const [showReplies, setShowReplies] = useState(!collapsed);
    const replyCount = review.replies?.length ?? 0;
    const [replyTo, setReplyTo] = useState<number | 'review' | null>(null);
    const [body, setBody] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const base = `/learning/courses/${encodeURIComponent(course.slug)}/reviews/${review.id}/replies`;
    const canReply = canRead && Array.isArray(review.replies);
    const open = (target: number | 'review', name?: string) => {
        setBody(name ? `@${name} ` : ''); setError(''); setReplyTo(current => current === target ? null : target);
    };
    const send = (event: FormEvent) => {
        event.preventDefault();
        if (busy || !body.trim()) return;
        router.post(applicationUrl(base), { body: body.trim() }, {
            preserveScroll: true, preserveState: true, onStart: () => { setBusy(true); setError(''); },
            onSuccess: () => { setBody(''); setReplyTo(null); setShowReplies(true); }, onError: errors => setError(Object.values(errors)[0] ?? 'Unable to post your reply.'),
            onFinish: () => setBusy(false),
        });
    };
    const actions = (key: number | 'review', reactions: CourseReview['reactions'], endpoint: string, name?: string, extra?: ReactNode) => ((canRead && (reactions || canReply)) || extra) &&
        <div className="pm-course-review-actions">
            {canRead && (reactions ? <CommentEngagementActions endpoint={endpoint} initial={reactions.viewer} total={reactions.total} canInteract onJoin={signIn}
                showReply={canReply} replying={replyTo === key} onReply={() => open(key, name)}/>
                : canReply && <button type="button" className="pm-home-action" aria-expanded={replyTo === key} onClick={() => open(key, name)}>Reply</button>)}
            {extra}
        </div>;
    const composer = (key: number | 'review') => replyTo === key && <form className="pm-lesson-form" onSubmit={send}>
        <CompactTextCommentEntry id={`review-${review.id}-reply-${key}`} label="Write a reply" placeholder="Write a reply..." body={body} onChange={setBody} maxLength={2000} required busy={busy} submitDisabled={!body.trim()} submitLabel="Post reply" reply onCancel={() => setReplyTo(null)}/>
        {error && <p className="pm-course-practice-error" role="alert">{error}</p>}
    </form>;
    return <>
            {actions('review', undefined, '')}
            {composer('review')}
            {collapsed && replyCount > 0 && <button type="button" className="pm-course-review-link" aria-expanded={showReplies} onClick={() => setShowReplies(value => !value)}>
                {showReplies ? 'Hide replies' : `View ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}`}
            </button>}
            {showReplies && !!review.replies?.length && <ul className="pm-course-review-replies">
                {review.replies.map((reply: CourseReviewReply) => <li key={reply.id}>
                    <Avatar name={reply.name} src={reply.avatar_path} size={32} disableDemoFallback/>
                    <div>
                        <p><strong>{reply.name}</strong> <time dateTime={reply.createdAt}>{formatDate(reply.createdAt)}</time></p>
                        <p className="pm-course-review-text"><CommentMentionText body={reply.body}/></p>
                        {actions(reply.id, reply.reactions, `/content-reactions/review-reply/${reply.id}`, reply.name, reply.own && <button type="button" className="pm-review-icon-action" title="Delete reply" aria-label="Delete reply"
                            onClick={() => { if (window.confirm('Delete this reply?')) router.delete(applicationUrl(`${base}/${reply.id}`), { preserveScroll: true, preserveState: true }); }}><Trash2 size={15} aria-hidden="true"/></button>)}
                        {composer(reply.id)}
                    </div>
                </li>)}
            </ul>}
    </>;
}

const Stars = ({ value, size = 16 }: { value: number; size?: number }) =>
    <span className="pm-course-review-five-stars" role="img" aria-label={`${value} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map(star => <Star key={star} size={size} fill={star <= Math.round(value) ? 'currentColor' : 'none'} aria-hidden="true"/>)}
    </span>;

const authorName = (review: CourseReview) => review.name ?? review.initials;
const LONG_REVIEW = 220;
const PAGE = 10;

const ReviewMeta = ({ review }: { review: CourseReview }) => <div className="pm-course-review-entry-meta">
    <Stars value={review.rating}/>
    <strong>{review.rating.toFixed(1)}</strong>
    {review.reviewedOn && <><span aria-hidden="true">·</span><time dateTime={review.reviewedOn}>Reviewed {formatDate(review.reviewedOn)}</time></>}
</div>;

function Helpful({ review, canRead, signedIn }: { review: CourseReview; canRead: boolean; signedIn: boolean }) {
    if (!review.reactions) return null;
    const { viewer, total } = review.reactions;
    if (canRead) return <ReactionPicker endpoint={`/content-reactions/review/${review.id}`} initial={viewer} total={total} canInteract onJoin={signIn} label="review" buttonLabel="This was helpful"/>;
    if (!signedIn) return <button type="button" className="pm-home-action" onClick={signIn}><span>This was helpful{total ? ` (${total})` : ''}</span><ThumbsUp size={17} aria-hidden="true"/></button>;
    return total ? <span className="pm-course-detail-meta">{total} found this helpful</span> : null;
}

function ReviewThread({ course, review, canRead, signedIn, own }: { course: DemoCourseDetailData; review: CourseReview; canRead: boolean; signedIn: boolean; own: boolean }) {
    const author = authorName(review);
    const long = review.body.length > LONG_REVIEW;
    const [expanded, setExpanded] = useState(false);

    return <article className="pm-course-review-entry">
        <header className="pm-course-review-author">
            <Avatar name={author} src={review.avatar_path} size={48} disableDemoFallback/>
            <strong>{author}{own && <span className="pm-course-review-you">You</span>}</strong>
        </header>
        <div className="pm-course-review-content">
            <div className="pm-course-review-top">
                <ReviewMeta review={review}/>
                <div className="pm-course-review-helpful"><Helpful review={review} canRead={canRead} signedIn={signedIn}/></div>
            </div>
            <p className={`pm-course-review-text${long && !expanded ? ' is-clamped' : ''}`}><CommentMentionText body={review.body}/></p>
            {long && <button type="button" className="pm-course-review-link" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? 'Show less' : 'Show more'}</button>}
            <ReviewConversation course={course} review={review} canRead={canRead} collapsed/>
        </div>
    </article>;
}

function FeaturedReviews({ reviews }: { reviews: CourseReview[] }) {
    const track = useRef<HTMLDivElement>(null);
    const [current, setCurrent] = useState(0);
    const step = () => (track.current?.firstElementChild?.clientWidth ?? 1) + 16;
    const go = (index: number) => track.current?.scrollTo({ left: index * step(), behavior: 'smooth' });

    return <section className="pm-course-review-featured" aria-label="Featured reviews">
        <div className="pm-course-review-heading">
            <h3>Featured reviews</h3>
            <div>
                <button type="button" aria-label="Previous featured review" onClick={() => go(Math.max(0, current - 1))}><ChevronLeft size={20} aria-hidden="true"/></button>
                <button type="button" aria-label="Next featured review" onClick={() => go(Math.min(reviews.length - 1, current + 1))}><ChevronRight size={20} aria-hidden="true"/></button>
            </div>
        </div>
        <div className="pm-course-review-track-row" ref={track} onScroll={event => setCurrent(Math.round(event.currentTarget.scrollLeft / step()))}>
            {reviews.map(review => <article key={review.id}>
                <ReviewMeta review={review}/>
                <p className="pm-course-review-text is-clamped"><CommentMentionText body={review.body}/></p>
            </article>)}
        </div>
        <div className="pm-course-review-dots">
            {reviews.map((review, index) => <button type="button" key={review.id} aria-label={`Show featured review ${index + 1}`} aria-current={index === current} onClick={() => go(index)}/>)}
        </div>
    </section>;
}

const likes = (review: CourseReview) => review.reactions?.total ?? 0;
const sorts = {
    helpful: { label: 'Most helpful', compare: (a: CourseReview, b: CourseReview) => likes(b) - likes(a) },
    newest: { label: 'Newest', compare: () => 0 },
    highest: { label: 'Highest rated', compare: (a: CourseReview, b: CourseReview) => b.rating - a.rating },
    lowest: { label: 'Lowest rated', compare: (a: CourseReview, b: CourseReview) => a.rating - b.rating },
};

/** Rating box beside featured reviews and the filterable list of every written review. */
export function CourseLearnerReviews({ course, reviews, distribution, hasMore, canRead = false, signedIn = false, writtenCount, ownReviewId, yourReview }: {
    course: DemoCourseDetailData; reviews: CourseReview[]; distribution: number[]; hasMore: boolean; canRead?: boolean; signedIn?: boolean;
    writtenCount?: number; ownReviewId?: number; yourReview?: ReactNode;
}) {
    const [stars, setStars] = useState<number | null>(null);
    const [learners, setLearners] = useState<'all' | 'completed'>('all');
    const [sort, setSort] = useState<keyof typeof sorts>('helpful');
    const [visible, setVisible] = useState(PAGE);
    const [writing, setWriting] = useState(false);
    const matches = reviews
        .filter(review => (stars === null || review.rating === stars) && (learners === 'all' || review.completed))
        .sort(sorts[sort].compare);
    const shown = matches.slice(0, visible);
    const featured = reviews.filter(review => review.rating >= 4)
        .sort((a, b) => likes(b) - likes(a) || b.rating - a.rating).slice(0, 6);
    const total = writtenCount ?? reviews.length;

    return <div className="pm-course-reviews-layout">
        <aside>
            {!!course.reviewCount && <><h3>Overall rating</h3>
                <CourseRatingBreakdown course={course} distribution={distribution} selected={stars} onSelect={setStars}/></>}
        </aside>
        <div className="pm-course-review-main">
            {yourReview ? <div className="pm-course-review-write">
                <button type="button" className="pm-course-review-all" aria-expanded={writing} onClick={() => setWriting(value => !value)}>
                    {writing ? 'Close' : ownReviewId ? 'Edit your review' : 'Write a review'}
                </button>
                {writing && yourReview}
            </div> : signedIn && <p className="pm-course-review-empty">Enroll in this course to write a review.</p>}
            {featured.length > 1 && <FeaturedReviews reviews={featured}/>}
            <div className="pm-course-review-heading">
                <h3>All reviews</h3>
                <span role="status">Showing: {shown.length} of {total}</span>
            </div>
            <div className="pm-course-review-filters">
                <select aria-label="Filter by learner" value={learners} onChange={event => { setLearners(event.target.value as 'all' | 'completed'); setVisible(PAGE); }}>
                    <option value="all">All learners</option>
                    <option value="completed">Completed the course</option>
                </select>
                <select aria-label="Filter by stars" value={stars ?? ''} onChange={event => { setStars(event.target.value ? Number(event.target.value) : null); setVisible(PAGE); }}>
                    <option value="">All stars</option>
                    {[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} {value === 1 ? 'star' : 'stars'}</option>)}
                </select>
                <select aria-label="Sort reviews" value={sort} onChange={event => setSort(event.target.value as keyof typeof sorts)}>
                    {Object.entries(sorts).map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}
                </select>
            </div>
            <div className="pm-course-review-list">
                {shown.map(review => <ReviewThread key={review.id} course={course} review={review} canRead={canRead} signedIn={signedIn} own={review.id === ownReviewId}/>)}
                {!shown.length && <p className="pm-course-review-empty">{reviews.length ? 'No written reviews match these filters.' : 'No written reviews are available for this course yet.'}</p>}
            </div>
            {matches.length > visible && <button type="button" className="pm-course-review-all" onClick={() => setVisible(value => value + PAGE)}>Show more reviews</button>}
            {hasMore && <p className="pm-course-detail-meta">Showing the latest {reviews.length} written reviews.</p>}
        </div>
    </div>;
}

/** Shared aggregate rating and distribution for the details page and lesson card. */
export function CourseRatingBreakdown({course,distribution,selected=null,onSelect}:{course:Pick<DemoCourseDetailData,'rating'|'reviewCount'>;distribution:number[];selected?:number|null;onSelect?:(stars:number|null)=>void}) {
    const total = course.reviewCount ?? 0;
    const rating = course.rating ?? 0;
    return <div className="pm-course-review-breakdown" aria-label="Rating distribution">
            <div className="pm-course-review-average">
                <strong>{rating ? rating.toFixed(1) : '—'}</strong>
                <Stars value={rating} size={18}/>
                <span className="pm-course-detail-meta">{total} {total === 1 ? 'review' : 'reviews'} for this course</span>
            </div>
            <div className="pm-course-review-distribution">
                {[5, 4, 3, 2, 1].map(stars => {
                    const count = distribution[stars - 1] ?? 0;
                    const percentage = total > 0 ? Math.min(100, count / total * 100) : 0;
                    const content = <>
                        <span>{stars} {stars === 1 ? 'star' : 'stars'}</span>
                        <span className="pm-course-review-track" aria-hidden="true"><span style={{width: `${percentage}%`}}/></span>
                        <span aria-label={`${count} ratings, ${percentage.toFixed(2)} percent`}>{Math.round(percentage)}%</span>
                    </>;
                    // Each bar is a filter: the usual way to read one end of the ratings.
                    return onSelect
                        ? <button type="button" className="pm-course-review-distribution-row" key={stars} disabled={!count} aria-pressed={selected === stars}
                            onClick={() => onSelect(selected === stars ? null : stars)}>{content}</button>
                        : <div className="pm-course-review-distribution-row" key={stars}>{content}</div>;
                })}
            </div>
        </div>;
}
