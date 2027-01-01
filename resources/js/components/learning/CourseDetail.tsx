import { Formatted } from '@/components/learning/Formatted';
import { UpdateBadge } from './CourseUpdates';
import { tr } from '@/lib/i18n';
import { applicationUrl } from '@/lib/application-url';
import { CourseCoverImage } from './CourseCoverImage';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { Link, router } from '@inertiajs/react';
import { Bookmark, BookOpen, ChartNoAxesColumnIncreasing, Check, ChevronDown, CircleHelp, ClipboardCheck, Clock3, Folder, Layers3, LayoutGrid, LockKeyhole, Star, ThumbsUp, type LucideIcon } from 'lucide-react';
import type { CatalogSettings } from './catalogSettings';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import type { CoursePracticeSettings, CourseResourceData, DemoCourseDetailData, CourseReview, OwnCourseReview } from '@/types/learning';
import { courseDetailLabels, isExamCourse, isPmp } from './courseDetailLabels';
import { CourseResourceList } from './CourseResourceList';
import { courseLanguageLabel } from './courseLanguageLabel';
import { CourseAiNote } from './CourseAiNote';
import { courseTopicHref } from './courseCatalogSearch';
import { CourseShareAction } from './CourseShareAction';
import { LessonFormattedText } from './LessonFormattedText';
import { LinkedReferences } from './LinkedReferences';
import { PublicPracticeExample } from './PublicPracticeExample';
import { ReviewEditor, type ReviewMutation } from './ReviewEditor';
import { RatingStars } from './RatingStars';
import { CourseLearnerReviews } from './CourseLearnerReviews';
import { courseActionError } from './courseActionError';
import { durationLabel } from './CoursePrototype';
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

function DetailSection({ id, title, children, className = '', ownTitle = false }: { id: CourseDetailTab; title: string; children: ReactNode; className?: string; ownTitle?: boolean }) {
    const copy = useContext(CourseDetailCopy);
    return <section id={`course-${id}`} tabIndex={-1} className={`pm-system-card pm-course-detail-card card co-panel ${className}`} aria-labelledby={`course-${id}-title`}>
        <h2 id={`course-${id}-title`}>{ownTitle ? title : copy?.[`detail_${id}`] ?? title}</h2>{children}
    </section>;
}

/** A titled part of a section. Everything on the course page stays open. */
function DetailBlock({ title, children }: { title: ReactNode; children: ReactNode }) {
    return <div className="co-block-part"><h3>{title}</h3>{children}</div>;
}

export function CourseEngagementActions({course,isMember,saved,saving,onSave,recommended,recommendCount,recommendationBusy,onRecommend,recommendGuestHref,hideRating=false,hideSave=false}: {
    course: Pick<DemoCourseDetailData,'slug'|'title'|'rating'|'reviewCount'>; isMember:boolean; saved:boolean; saving:boolean; onSave:()=>void;
    recommended:boolean; recommendCount:number; recommendationBusy:boolean; onRecommend:()=>void; recommendGuestHref?:string; hideRating?:boolean; hideSave?:boolean;
}) {
    const reviewCount = course.reviewCount ?? 0;
    const rating = course.rating != null && reviewCount > 0 ? course.rating : null;
    const recommendationLabel = `${recommendCount} ${recommendCount === 1 ? 'recommendation' : 'recommendations'}`;
    const recommendationContent = <><ThumbsUp aria-hidden="true" size={19} fill={recommended ? 'currentColor' : 'none'} /><strong>{recommendCount}</strong></>;
    return <div className="pm-course-detail-actions" aria-label="Course actions">
                {isMember && !hideSave && <button type="button" className="pm-home-action" onClick={onSave} aria-pressed={saved} disabled={saving} aria-label={saved ? 'Remove saved course' : 'Save course'} title={saved ? 'Remove saved course' : 'Save course'}><Bookmark size={19} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" /></button>}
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

/** The page prints this heading itself, so the same one at the start of the written text is left out. */
const withoutOwnHeading = (text: string) => text.replace(/^\s*(?:#{1,6}\s*|\*\*)?about (?:this|the) course(?:\*\*)?:?[ \t]*(?:\r?\n)+/i, '');

/** A course with no goals, notes or longer description gets no empty box. */
export const hasOverview = (course: DemoCourseDetailData) => !!(course.objectives?.length || course.presentation?.tags?.length || course.topicTags?.length
    || [course.presentation?.audience, course.presentation?.language, course.presentation?.course_note].some(value => value?.trim())
    || (course.overview || course.summary).trim() !== course.summary.trim());

export function CourseDetailOverview({ course }: { course: DemoCourseDetailData }) {
    const copy = useContext(CourseDetailCopy);
    const goals = course.objectives ?? [];
    const skills = [...new Set(course.presentation?.tags?.length ? course.presentation.tags : course.topicTags ?? [])];
    if (!hasOverview(course)) return null;
    return <DetailSection id="overview" ownTitle={goals.length > 0} title={goals.length ? copy?.outcomes_title ?? 'What you’ll learn' : 'About this course'} className="pm-course-detail-about">
        {goals.length > 0 && <ul className="co-learn-list">{goals.map((goal, index) => <li key={index}><Check size={18} aria-hidden="true"/><span>{goal}</span></li>)}</ul>}
        {(course.overview || course.summary).trim() !== course.summary.trim() && <div className="pm-course-detail-information">{goals.length > 0 && <h3>About this course</h3>}<div className="pm-course-detail-full-description"><LessonFormattedText text={withoutOwnHeading(course.overview || course.summary)}/></div></div>}
        {([
            ['Who it’s for', course.presentation?.audience],
            ['Course language', course.presentation?.language],
            ['Course note', course.presentation?.course_note],
        ] as const).filter(([, value]) => value?.trim()).map(([label, value]) => <div className="pm-course-detail-information" key={label}><h3>{label === 'Who it’s for' ? (copy?.audience_title ?? label) : label}</h3><div className="pm-course-detail-full-description">{label === 'Course language' ? courseLanguageLabel(value ?? '') : <Formatted text={value}/>}</div></div>)}
        {skills.length > 0 && <><h3>Topics</h3><ul className="co-skills">{skills.map(skill => <li key={skill}>{skill}</li>)}</ul></>}
    </DetailSection>;
}

/** The whole syllabus, always open: every published lesson is listed once with its own action. */
export function CourseDetailCurriculum({ course, canRead, preview = false, previewAll = false, lessonRoot = '/learning' }: { course: DemoCourseDetailData; canRead: boolean; preview?: boolean; previewAll?: boolean; lessonRoot?: string }) {
    const copy = useContext(CourseDetailCopy);
    const lessons = course.lessons.map((lesson, position) => ({ lesson, position, group: lesson.sectionTitle || 'Lessons' }));
    const outline: { title: string; topics: string[]; summary?: string }[] = course.outline?.length ? course.outline
        : [...new Set(lessons.map(item => item.group))].map(title => ({ title, topics: [] }));
    const unplaced = lessons.filter(item => !outline.some(section => section.title === item.group));
    // Lessons that no outline section names come first: they are the ones a learner opens.
    const sections: typeof outline = unplaced.length ? [{ title: 'Lessons', topics: [] }, ...outline] : outline;
    const offset = unplaced.length ? 1 : 0;
    const topics = outline.reduce((sum, section) => sum + section.topics.length, 0);
    const lessonHref = (position: number) => applicationUrl(`${lessonRoot}/courses/${encodeURIComponent(course.slug)}/lessons/${position + 1}`);
    // The first section starts open so the outline shows what a lesson looks like.
    const [open, setOpen] = useState<number[]>([0]);
    const allOpen = sections.every((_, index) => open.includes(index));
    const time = (rows: typeof lessons) => durationLabel(rows.reduce((sum, item) => sum + (item.lesson.minutes ?? 0), 0));
    const row = ({ lesson, position }: (typeof lessons)[number]) => <li className="co-lesson" key={`lesson-${position}`}>
        <span>{lesson.title} <UpdateBadge kind={lesson.badge}/>{lesson.minutes ? <small> {lesson.minutes} min</small> : null}</span>
        {canRead ? <Link href={lessonHref(position)}>Open lesson</Link> : previewAll || (preview && position === 0) ? <Link href={lessonHref(position)}>Preview</Link> : <span className="co-lesson-locked"><LockKeyhole size={14} aria-hidden="true"/> Locked</span>}
    </li>;
    return <DetailSection id="curriculum" title={copy?.syllabus_title ?? 'Course curriculum'} className="pm-course-detail-curriculum">
        <p className="pm-course-detail-meta">{[`${outline.length} ${outline.length === 1 ? 'section' : 'sections'}`, topics > 0 ? `${topics} topics` : null, notesLabel(course), 'Self-paced'].filter(Boolean).join(' · ')}</p>
        {sections.length > 1 && <button type="button" className="co-expand" onClick={() => setOpen(allOpen ? [] : sections.map((_, index) => index))}>{allOpen ? 'Collapse all' : 'Expand all'}</button>}
        <ol className="co-route">
        {sections.map((section, index) => {
            const own = index < offset ? unplaced : lessons.filter(item => item.group === section.title);
            const number = index - offset + 1;
            const loose = own.filter(item => !section.topics.includes(item.lesson.topicTitle ?? ''));
            const topicCount = section.topics.length;
            return <li className="co-stop" key={`${index}-${section.title}`}>
                <span className="co-marker" aria-hidden="true">{index < offset ? <BookOpen size={16}/> : number}</span>
                <h3><button type="button" className="co-stop-toggle" aria-expanded={open.includes(index)} aria-controls={`course-section-${index}`} onClick={() => setOpen(current => current.includes(index) ? current.filter(item => item !== index) : [...current, index])}>
                    <span>{section.title}<span className="co-module-meta">{[topicCount ? `${topicCount} ${topicCount === 1 ? 'topic' : 'topics'}` : null, own.length ? `${own.length} ${own.length === 1 ? 'lesson' : 'lessons'}` : null, time(own) || null].filter(Boolean).join(' · ')}</span></span>
                    <ChevronDown size={20} aria-hidden="true"/>
                </button></h3>
                <div className="co-stop-body" id={`course-section-${index}`} hidden={!open.includes(index)}>
                {section.summary && <div className="pm-course-detail-meta"><Formatted text={section.summary}/></div>}
                <ul>
                    {section.topics.map((topic, topicIndex) => {
                        const linked = own.filter(item => item.lesson.topicTitle === topic);
                        if (linked.length === 1 && linked[0].lesson.title === topic) return row(linked[0]);
                        return <li className="co-topic" key={`topic-${topicIndex}`}><span>{topic}{time(linked) && <small> {time(linked)}</small>}</span>{linked.length > 0 && <ul>{linked.map(row)}</ul>}</li>;
                    })}
                    {loose.map(row)}
                </ul>
                </div>
            </li>;
        })}
        </ol>
        {!course.lessons.length && !topics && <p>{copy?.syllabus_empty ?? 'No curriculum has been published yet.'}</p>}
        {course.lessons.length > 0 && <p className="pm-course-detail-meta">{canRead ? 'Your lessons and documents are available in the course player.' : previewAll ? 'Staff preview: open any lesson. Nothing is saved.' : preview ? <>Read the first lesson before you enroll. <Link href={lessonHref(0)}>Preview lesson</Link></> : <>The outline is open to browse. Enroll to access the lessons. <Link href={lessonHref(0)}>View lesson outline</Link></>}</p>}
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
        {!!course.presentation?.practice_examples?.length && <><p>Explore these practice examples and suggested responses.</p>{course.presentation.practice_examples.map((example, index) => <DetailBlock key={example.id??index} title={example.question}><PublicPracticeExample example={example}/></DetailBlock>)}</>}
        {!!lessonScenarios.length && <><p>{lessonScenarios.length} lesson practice {lessonScenarios.length===1?'scenario':'scenarios'} with AI feedback.</p>{canRead&&<DetailBlock title="Lesson practice scenarios"><ul className="pm-course-detail-resource-notes">{lessonScenarios.map(({lesson,index})=><li key={index}><Link href={applicationUrl(`${lessonRoot}/courses/${encodeURIComponent(course.slug)}/lessons/${index+1}#lesson-practice-scenario`)}>{lesson.title}</Link></li>)}</ul></DetailBlock>}</>}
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

/** Files need access; the sources a course was written from are shown to everyone. */
export const hasResources = (course: DemoCourseDetailData, resources: CourseResourceData[], canRead: boolean) =>
    !!course.presentation?.source_attribution?.trim() || (canRead && resources.length > 0);

export function CourseDetailResourcesPanel({ course, resources, canRead }: { course: DemoCourseDetailData; resources: CourseResourceData[]; canRead: boolean }) {
    if (!hasResources(course, resources, canRead)) return null;
    const sources = course.presentation?.source_attribution?.trim();
    return <DetailSection id="resources" title="Resources">
        {sources && <div className="pm-course-detail-information"><h3>Sources</h3><LinkedReferences text={sources}/></div>}
        {canRead && resources.length > 0 && <CourseResourceList courseSlug={course.slug} resources={resources} canRead={canRead}/>}
    </DetailSection>;
}

export function CourseDetailExtraPanel({ active, course, reviews = [], ratingDistribution = [], hasMoreReviews = false, ownReview, canRead = false, signedIn = false, writtenReviewCount }: { signedIn?: boolean; writtenReviewCount?: number; active: 'reviews' | 'questions'; course: DemoCourseDetailData; practice: CoursePracticeSettings; reviews?: CourseReview[]; ratingDistribution?: number[]; hasMoreReviews?: boolean; ownReview?: OwnCourseReview | null; canRead?: boolean }) {
    if (active === 'questions') {
        const items = course.presentation?.faq ?? [];
        if (!items.length) return null;
        return <DetailSection id="questions" title="Q&A">{items.map(({question, answer}, index) => <DetailBlock key={index} title={question}><p>{answer}</p></DetailBlock>)}</DetailSection>;
    }
    return <DetailSection id="reviews" title="Learner reviews" className="pm-course-reviews-section">
        <CourseLearnerReviews course={course} reviews={reviews} distribution={ratingDistribution} hasMore={hasMoreReviews} canRead={canRead} signedIn={signedIn} writtenCount={writtenReviewCount} ownReviewId={ownReview?.id}
            yourReview={canRead ? <CourseReviewForm key={course.slug} course={course} ownReview={ownReview}/> : undefined}/>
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
        description = 'Preview every lesson as learners see it. Nothing is saved.';
        action = lessonHref ? <Link className="pm-guide-button" href={applicationUrl(lessonHref)}>Preview lessons</Link> : null;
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
    return <section className="pm-system-card pm-course-detail-card card co-panel pm-course-detail-provider" id="course-provider" aria-labelledby="pm-course-provider-title">
        <h2 id="pm-course-provider-title">{copy?.detail_provider ?? 'Course provider'}</h2><strong>{course.presentation?.provider_name ?? 'PMwaypoint by ITQAN'}</strong><div><Formatted text={course.presentation?.provider_description ?? 'Project management learning and exam preparation resources.'}/></div><CourseAiNote/>
    </section>;
}
