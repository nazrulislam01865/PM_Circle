import { tr } from '@/lib/i18n';
import { applicationUrl } from '@/lib/application-url';
import { CourseCoverImage } from './CourseCoverImage';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { Link, router } from '@inertiajs/react';
import { Bookmark, BookOpen, ChartNoAxesColumnIncreasing, CircleHelp, ClipboardCheck, Clock3, Folder, Layers3, LayoutGrid, LockKeyhole, Star, ThumbsUp, type LucideIcon } from 'lucide-react';
import type { CatalogSettings } from './catalogSettings';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import type { CoursePracticeSettings, CourseResourceData, DemoCourseDetailData, CourseReview, OwnCourseReview } from '@/types/learning';
import { courseDetailLabels, isExamCourse, isPmp } from './courseDetailLabels';
import { CourseResourceList } from './CourseResourceList';
import { courseLanguageLabel } from './courseLanguageLabel';
import { courseTopicHref } from './courseCatalogSearch';
import { CourseShareAction } from './CourseShareAction';
import { LessonFormattedText } from './LessonFormattedText';
import { PublicPracticeExample } from './PublicPracticeExample';
import { ReviewEditor, type ReviewMutation } from './ReviewEditor';
import { RatingStars } from './RatingStars';
import { CourseLearnerReviews } from './CourseLearnerReviews';
import { courseActionError } from './courseActionError';
export { courseActionError } from './courseActionError';

export const CourseDetailCopy = createContext<CatalogSettings | undefined>(undefined);
export type CourseDetailTab = 'overview' | 'curriculum' | 'practice' | 'reviews' | 'questions' | 'resources';
const tabs: { key: CourseDetailTab; label: string; icon: LucideIcon }[] = [
    { key: 'overview', label: 'Overview', icon: LayoutGrid },
    { key: 'curriculum', label: 'Curriculum', icon: BookOpen },
    { key: 'practice', label: 'Practice & Exams', icon: ClipboardCheck },
    { key: 'reviews', label: 'Reviews', icon: Star },
    { key: 'questions', label: 'Q&A', icon: CircleHelp },
    { key: 'resources', label: 'Resources', icon: Folder },
];
const hasVideo = (course: DemoCourseDetailData) => course.lessons.some(lesson => lesson.hasVideo);
const duration = (course: DemoCourseDetailData) => course.minutes <= 0 ? tr('Self-paced') : course.minutes < 60 ? tr('{0} minutes estimated study', [course.minutes]) : course.minutes === 60 ? tr('{0} hour estimated study', [1]) : tr('{0} hours estimated study', [Number((course.minutes / 60).toFixed(1))]);
const notesLabel = (course: DemoCourseDetailData) => `${course.lessons.length} ${course.lessons.length === 1 ? 'lesson' : 'lessons'}`;

export function CourseDetailTabs({ active, onChange, showResources = false, showQuestions = false }: { active: CourseDetailTab; onChange: (tab: CourseDetailTab) => void; showResources?: boolean; showQuestions?: boolean }) {
    return <nav className="pm-course-detail-tabs pm-workspace-tabs" aria-label="Course details sections">
        {tabs.filter(tab => (tab.key !== 'resources' || showResources) && (tab.key !== 'questions' || showQuestions)).map(({ key, label, icon: Icon }) => <button type="button" key={key} className={`pm-course-detail-tab pm-workspace-tab${active === key ? ' is-active' : ''}`} aria-current={active === key ? 'location' : undefined} aria-controls={`course-${key}`} onClick={() => onChange(key)}><Icon aria-hidden="true" /><span>{label}</span></button>)}
    </nav>;
}

function DetailSection({ id, title, children, className = '' }: { id: CourseDetailTab; title: string; children: ReactNode; className?: string }) {
    const copy = useContext(CourseDetailCopy);
    return <section id={`course-${id}`} tabIndex={-1} className={`pm-system-card pm-course-detail-card ${className}`} aria-labelledby={`course-${id}-title`}>
        <h2 id={`course-${id}-title`}>{copy?.[`detail_${id}`] ?? title}</h2>{children}
    </section>;
}

function Disclosure({ title, children, open }: { title: ReactNode; children: ReactNode; open?: boolean }) {
    return <details className="pm-course-detail-disclosure" open={open}><summary>{title}</summary><div className="pm-course-detail-disclosure-content">{children}</div></details>;
}

export function CourseEngagementActions({course,isMember,saved,saving,onSave,recommended,recommendCount,recommendationBusy,onRecommend,recommendGuestHref,hideRating=false}: {
    course: Pick<DemoCourseDetailData,'slug'|'title'|'rating'|'reviewCount'>; isMember:boolean; saved:boolean; saving:boolean; onSave:()=>void;
    recommended:boolean; recommendCount:number; recommendationBusy:boolean; onRecommend:()=>void; recommendGuestHref?:string; hideRating?:boolean;
}) {
    const reviewCount = course.reviewCount ?? 0;
    const rating = course.rating != null && reviewCount > 0 ? course.rating : null;
    const recommendationLabel = `${recommendCount} ${recommendCount === 1 ? 'recommendation' : 'recommendations'}`;
    const recommendationContent = <><ThumbsUp aria-hidden="true" size={19} fill={recommended ? 'currentColor' : 'none'} /><strong>{recommendCount}</strong></>;
    return <div className="pm-course-detail-actions" aria-label="Course actions">
                {isMember && <button type="button" className="pm-home-action" onClick={onSave} aria-pressed={saved} disabled={saving} aria-label={saved ? 'Remove saved course' : 'Save course'} title={saved ? 'Remove saved course' : 'Save course'}><Bookmark size={19} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" /></button>}
                <CourseShareAction slug={course.slug} title={course.title}/>
                {!hideRating && <span className="pm-course-detail-hero-rating"><RatingStars rating={rating} showValue/></span>}
                {isMember ? <button type="button" className="pm-home-action pm-course-recommendation" aria-pressed={recommended} aria-label={`${recommended ? 'Remove recommendation' : 'Recommend course'} · ${recommendationLabel}`} title={recommended ? 'Remove recommendation' : 'Recommend course'} disabled={recommendationBusy} onClick={onRecommend}>{recommendationContent}</button>
                    : recommendGuestHref ? <Link className="pm-home-action pm-course-recommendation" href={applicationUrl(recommendGuestHref)} aria-label={`Sign in or finish joining to recommend · ${recommendationLabel}`} title="Sign in or finish joining to recommend">{recommendationContent}</Link>
                    : <span className="pm-course-recommendation" role="img" aria-label={recommendationLabel}>{recommendationContent}</span>}
            </div>;
}

export function CourseDetailHero({ course, isMember, saved, saving, onSave, saveError, catalogRoot, recommended, recommendCount, recommendationBusy, onRecommend, recommendError, recommendGuestHref }: {
    course: DemoCourseDetailData; isMember: boolean; saved: boolean; saving: boolean; catalogRoot: string;
    onSave: () => void; saveError?: string;
    recommended: boolean; recommendCount: number; recommendationBusy: boolean; onRecommend: () => void; recommendError?: string; recommendGuestHref?: string;
}) {
    const { topics } = courseDetailLabels(course);
    return <header className="pm-course-detail-hero" aria-labelledby="pm-course-detail-title">
        <figure className="pm-course-detail-cover">
            <CourseCoverImage src={course.coverUrl} lazy={false}/>
            <figcaption className="pm-course-detail-cover-caption">Self-paced study · {hasVideo(course) ? 'Video & reading' : 'No video'}</figcaption>
        </figure>
        <div className="pm-course-detail-heading">
            <h1 id="pm-course-detail-title">{course.title}</h1>
            <CourseEngagementActions {...{course,isMember,saved,saving,onSave,recommended,recommendCount,recommendationBusy,onRecommend,recommendGuestHref}}/>
            <p className="pm-course-detail-summary">{course.summary}</p>
            <p className="pm-course-detail-facts">
                <span className="pm-course-detail-fact"><Clock3 aria-hidden="true" /><span>{duration(course)}</span></span>
                <span className="pm-course-detail-fact"><ChartNoAxesColumnIncreasing aria-hidden="true" /><span>{course.level}</span></span>
                <span className="pm-course-detail-fact"><BookOpen aria-hidden="true" /><span>{notesLabel(course)}</span></span>
            </p>
            {topics.length > 0 && <ul className="pm-course-detail-tags" aria-label="Course topics">{topics.map(topic => <li key={topic}><Link href={applicationUrl(courseTopicHref(catalogRoot, topic))}>{topic}</Link></li>)}</ul>}
            {saveError && <p className="pm-course-practice-error" role="alert">{saveError}</p>}
            {recommendError && <p className="pm-course-practice-error" role="alert">{recommendError}</p>}
        </div>
    </header>;
}

export function CourseDetailOverview({ course }: { course: DemoCourseDetailData }) {
    const copy = useContext(CourseDetailCopy);
    const goals = course.objectives?.length ? course.objectives : course.lessons.map(lesson => lesson.title);
    return <DetailSection id="overview" title="About this course" className="pm-course-detail-about">
        <div className="pm-course-detail-full-description"><LessonFormattedText text={course.overview || course.summary}/></div>
        {goals.length > 0 && <div className="pm-course-detail-learn-inner"><h3>{copy?.outcomes_title ?? 'What you’ll learn'}</h3><ul>{goals.map((goal, index) => <li key={index}>{goal}</li>)}</ul></div>}
        {([
            ['Who it’s for', course.presentation?.audience],
            ['Course language', course.presentation?.language],
            ['Reference', course.presentation?.source_attribution],
            ['Course note', course.presentation?.course_note],
        ] as const).filter(([, value]) => value?.trim()).map(([label, value]) => <div className="pm-course-detail-information" key={label}><h3>{label === 'Who it’s for' ? (copy?.audience_title ?? label) : label}</h3><p className="pm-course-detail-full-description">{label === 'Course language' ? courseLanguageLabel(value ?? '') : value}</p></div>)}
    </DetailSection>;
}

export function CourseDetailCurriculum({ course, canRead, lessonRoot = '/learning' }: { course: DemoCourseDetailData; canRead: boolean; lessonRoot?: string }) {
    const sections = course.outline?.length ? course.outline : course.lessons.map(lesson => ({ title: lesson.title, topics: [lesson.title], summary: undefined }));
    const count = sections.reduce((sum, section) => sum + section.topics.length, 0);
    return <DetailSection id="curriculum" title="Course curriculum" className="pm-course-detail-curriculum">
        <p className="pm-course-detail-meta">{sections.length} sections · {count} topics · Self-paced</p>
        {sections.map((section, index) => <Disclosure key={`${index}-${section.title}`} open={index === 0 ? true : undefined} title={<>{index + 1}. {section.title} <span className="pm-course-detail-meta">· {section.topics.length} {section.topics.length === 1 ? 'topic' : 'topics'}</span></>}>
            {section.summary && <p className="pm-course-detail-meta">{section.summary}</p>}<ul className="pm-course-detail-topics">{section.topics.map((topic, topicIndex) => {
                const linked = course.lessons.flatMap((lesson, position) => lesson.sectionTitle === section.title && lesson.topicTitle === topic ? [{ lesson, position }] : []);
                const href = (position: number) => `${lessonRoot}/courses/${encodeURIComponent(course.slug)}/lessons/${position + 1}`;
                const singleMatch = linked.length === 1 && linked[0].lesson.title === topic;
                return <li key={topicIndex}>{index + 1}.{topicIndex + 1} {singleMatch ? <Link href={applicationUrl(href(linked[0].position))}>{topic}</Link> : <>{topic}{linked.map(({lesson, position}) => <div className="pm-course-detail-meta" key={position}><Link href={applicationUrl(href(position))}>{lesson.title}</Link></div>)}</>}</li>;
            })}</ul>
        </Disclosure>)}
        {!sections.length && <p>No curriculum has been published yet.</p>}
        {course.lessons.length > 0 && <p className="pm-course-detail-meta">{canRead ? 'Your lessons and documents are available in the course player.' : <>The outline is open to browse. Enroll to access the lessons. <Link href={applicationUrl(`${lessonRoot}/courses/${encodeURIComponent(course.slug)}/lessons/1`)}>View lesson outline</Link></>}</p>}
    </DetailSection>;
}

export function CourseDetailPracticePanel({ course, practice, canRead, lessonRoot = '/learning' }: { course: DemoCourseDetailData; practice: CoursePracticeSettings; canRead: boolean; lessonRoot?: string }) {
    const [section, setSection] = useState('');
    const [topic, setTopic] = useState('');
    const [starting, setStarting] = useState(false);
    const [error, setError] = useState('');
    const lock = useRef(false);
    const selectedSection = practice.sections.find(item => item.title === section);
    const available = topic ? (selectedSection?.topics.find(item => item.title === topic)?.available ?? 0) : section ? (selectedSection?.available ?? 0) : practice.available;
    const ready = practice.enabled && practice.questionCount > 0 && available >= practice.questionCount;
    const start = () => {
        if (lock.current || !canRead || !ready) return;
        lock.current = true; setError(''); setStarting(true);
        router.post(applicationUrl(`/learning/courses/${encodeURIComponent(course.slug)}/practice/start`), { section: section || null, topic: topic || null }, {
            onError: errors => setError(errors.topic || errors.section || 'Could not start this practice.'),
            onHttpException: response => { setError(courseActionError(response.status)); return false; },
            onNetworkError: () => { setError('Connection failed. Check your connection and try again.'); return false; },
            onFinish: () => { lock.current = false; setStarting(false); },
        });
    };
    const lessonScenarios = course.lessons.map((lesson,index)=>({lesson,index})).filter(({lesson})=>lesson.hasPracticeScenario);
    return <DetailSection id="practice" title="Practice & Exams" className="pm-course-practice-panel">
        {!!course.presentation?.practice_examples?.length && <><p>Explore these practice examples and suggested responses.</p>{course.presentation.practice_examples.map((example, index) => <Disclosure key={example.id??index} title={example.question}><PublicPracticeExample example={example}/></Disclosure>)}</>}
        {!!lessonScenarios.length && <><p>{lessonScenarios.length} lesson practice {lessonScenarios.length===1?'scenario':'scenarios'} with AI feedback.</p>{canRead&&<Disclosure title="Lesson practice scenarios"><ul className="pm-course-detail-resource-notes">{lessonScenarios.map(({lesson,index})=><li key={index}><Link href={applicationUrl(`${lessonRoot}/courses/${encodeURIComponent(course.slug)}/lessons/${index+1}#lesson-practice-scenario`)}>{lesson.title}</Link></li>)}</ul></Disclosure>}</>}
        {practice.enabled ? canRead ? <div className="pm-course-detail-practice-controls">
            <p>Practice published questions linked to this course curriculum. Answers are scored automatically, with explanations after submission.</p>
            <div className="pm-course-practice-summary"><span><ClipboardCheck size={18}/>{practice.questionCount} questions</span><span><Clock3 size={18}/>{practice.durationMinutes} minutes</span><span><Layers3 size={18}/>{practice.sections.length} sections</span></div>
            <div className="pm-course-practice-field"><AdminChoice id="pm-course-practice-scope" label="Practice scope" value={section ? `section:${section}` : 'all'} options={[{value: 'all', label: `Full course (${practice.available} available)`}, ...practice.sections.map(item => ({value: `section:${item.title}`, label: `${item.title} (${item.available})`}))]} onChange={value => { setSection(value === 'all' ? '' : value.slice('section:'.length)); setTopic(''); setError(''); }} disabled={starting}/></div>
            {selectedSection && <div className="pm-course-practice-field"><AdminChoice id="pm-course-practice-topic" label="Curriculum topic" value={topic ? `topic:${topic}` : 'all'} options={[{value: 'all', label: `All topics (${selectedSection.available} available)`}, ...selectedSection.topics.map(item => ({value: `topic:${item.title}`, label: `${item.title} (${item.available})`}))]} onChange={value => { setTopic(value === 'all' ? '' : value.slice('topic:'.length)); setError(''); }} disabled={starting}/></div>}
            {!ready && <p className="pm-course-practice-hint">Not enough published questions for this selection.</p>}
            {error && <p role="alert" className="pm-course-practice-error">{error}</p>}
            <button type="button" className="pm-guide-button pm-course-practice-start" onClick={start} disabled={!ready || starting}>{starting ? 'Starting…' : 'Start practice exam'}</button>
        </div> : <p className="pm-course-detail-locked-note"><LockKeyhole size={16} aria-hidden="true"/> Enroll with eligible membership to start practice.</p> : !course.presentation?.practice_examples?.length && !lessonScenarios.length && <p>Practice is not published for this course yet.</p>}
        {isPmp(course) && <Link href={applicationUrl("/exams/pmp")} className="pm-guide-button is-outline pm-course-detail-exam-link">Open PMP Exam Simulator</Link>}
    </DetailSection>;
}

export function CourseDetailResourcesPanel({ course, resources, canRead }: { course: DemoCourseDetailData; resources: CourseResourceData[]; canRead: boolean }) {
    if (!canRead || !resources.length) return null;
    return <DetailSection id="resources" title="Resources">
        <CourseResourceList courseSlug={course.slug} resources={resources} canRead={canRead}/>
    </DetailSection>;
}

export function CourseDetailExtraPanel({ active, course, reviews = [], ratingDistribution = [], hasMoreReviews = false, ownReview, canRead = false }: { active: 'reviews' | 'questions'; course: DemoCourseDetailData; practice: CoursePracticeSettings; reviews?: CourseReview[]; ratingDistribution?: number[]; hasMoreReviews?: boolean; ownReview?: OwnCourseReview | null; canRead?: boolean }) {
    if (active === 'questions') {
        const items = course.presentation?.faq ?? [];
        if (!items.length) return null;
        return <DetailSection id="questions" title="Q&A">{items.map(({question, answer}, index) => <Disclosure key={index} title={question}><p>{answer}</p></Disclosure>)}</DetailSection>;
    }
    return <DetailSection id="reviews" title="Learner reviews" className="pm-course-reviews-section">
        <CourseLearnerReviews course={course} reviews={reviews} distribution={ratingDistribution} hasMore={hasMoreReviews}/>
        {canRead && <CourseReviewForm key={course.slug} course={course} ownReview={ownReview}/>}
    </DetailSection>;
}

export function CourseReviewForm({course, ownReview, compact=false}: {course: Pick<DemoCourseDetailData,'slug'>; ownReview?: OwnCourseReview | null; compact?:boolean}) {
    const [busy, setBusy] = useState(false);
    const lock = useRef(false);
    const [error, setError] = useState('');
    const mutate = (method: 'post' | 'delete', data: ReviewMutation | Record<string, never>) => new Promise<boolean>(resolve => {
        if (lock.current) { resolve(false); return; }
        lock.current = true; setBusy(true); setError('');
        let succeeded = false;
        router.visit(applicationUrl(`/learning/courses/${encodeURIComponent(course.slug)}/reviews`), {
            method, data, preserveScroll: true, preserveState: true,
            onSuccess: () => { succeeded = true; },
            onError: errors => setError(errors.body || errors.rating || errors.comment_id || 'Unable to update review.'),
            onHttpException: response => { setError(courseActionError(response.status)); return false; },
            onNetworkError: () => { setError('Connection failed. Please try again.'); return false; },
            onFinish: () => { lock.current = false; setBusy(false); resolve(succeeded); },
        });
    });
    return <ReviewEditor title="Rate this course" compact={compact} own={ownReview} busy={busy} error={error} save={data => mutate('post', data)} remove={() => mutate('delete', {})}/>;
}

export function CourseAccessCard({ course, practice, resources, isMember, isAuthenticated, isAdmin = false, eligible, enrolled, memberTier, submitting, onEnroll, onViewCurriculum, lessonHref, error }: {
    course: DemoCourseDetailData; practice: CoursePracticeSettings; resources: CourseResourceData[]; isMember: boolean; isAuthenticated: boolean; isAdmin?: boolean; eligible: boolean; enrolled: boolean; memberTier: 'free' | 'plus' | 'pro'; submitting: boolean; onEnroll: () => void; onViewCurriculum: () => void; lessonHref?: string; error?: string;
}) {
    const paid = course.accessTier !== 'free';
    const requiredPlan = course.accessTier === 'pro' ? 'Pro' : 'Plus or Pro';
    const canRead = isMember && enrolled && eligible;
    let action: ReactNode;
    let description: string;
    if (canRead) {
        description = 'Your enrollment is active.';
        action = lessonHref ? <Link className="pm-guide-button" href={applicationUrl(lessonHref)}>Continue learning</Link> : null;
    } else if (isAdmin) {
        description = 'Preview the published course outline.';
        action = null;
    } else if (!isMember) {
        description = paid ? `Join PMwaypoint and choose ${requiredPlan} to access this course.` : 'Join the community for free to enroll in this course.';
        action = <Link className="pm-guide-button" href={applicationUrl(isAuthenticated ? '/join/step/2' : '/register')}>{isAuthenticated ? 'Finish joining' : 'Join to enroll'}</Link>;
    } else if (!eligible) {
        description = 'This course is not included in your current membership. You can still view its published outline.';
        action = <Link className="pm-guide-button" href={applicationUrl("/membership?view=usage")}><LockKeyhole size={16} aria-hidden="true"/> Plan &amp; usage</Link>;
    } else {
        description = paid ? `Included with your ${memberTier === 'plus' ? 'Plus' : 'Pro'} membership.` : 'Free for PMwaypoint community members.';
        action = <button type="button" className="pm-guide-button" onClick={onEnroll} disabled={submitting} aria-busy={submitting}>{submitting ? 'Enrolling…' : 'Enroll now'}</button>;
    }
    return <section className="pm-system-card pm-course-detail-card pm-course-detail-access" aria-label="Course enrollment">
        <span className={`pm-course-detail-access-label${isMember && !eligible ? " is-locked" : ""}`}>{isMember && !eligible ? <><LockKeyhole size={14} aria-hidden="true"/> Locked</> : canRead ? 'Enrolled' : paid ? requiredPlan : 'Free course'}</span>
        <h2>{isMember && !eligible ? 'Membership access required' : canRead ? 'Ready to study' : paid ? isMember && eligible ? 'Included with your membership' : `Included with ${requiredPlan}` : 'Free for community members'}</h2>
        <p>{description}</p>
        <div className="pm-course-detail-access-buttons">{action}<button type="button" className="pm-guide-button is-outline" onClick={onViewCurriculum}>View course outline</button></div>
        {error && <p className="pm-course-practice-error" role="alert">{error}</p>}
        <ul className="pm-course-detail-perks"><li>{isExamCourse(course) ? 'Self-paced exam-focused study' : 'Self-paced project management study'}</li><li>{notesLabel(course)}</li>{(!!course.presentation?.practice_examples?.length || course.lessons.some(lesson=>lesson.hasPracticeScenario)) && <li>Practice examples</li>}{practice.enabled && practice.available > 0 && <li>Published practice questions</li>}{resources.length > 0 && <li>{resources.length} course {resources.length === 1 ? 'resource' : 'resources'}</li>}{course.certificateEnabled && course.lessons.length > 0 && <li>Completion certificate after completing all lessons</li>}</ul>
    </section>;
}

export function CourseProviderCard({ course }: {course: DemoCourseDetailData}) {
    const copy = useContext(CourseDetailCopy);
    return <section className="pm-system-card pm-course-detail-card pm-course-detail-provider" aria-labelledby="pm-course-provider-title">
        <h2 id="pm-course-provider-title">{copy?.detail_provider ?? 'Course provider'}</h2><strong>{course.presentation?.provider_name ?? 'PMwaypoint by ITQAN'}</strong><p>{course.presentation?.provider_description ?? 'Project management learning and exam preparation resources.'}</p>
    </section>;
}
