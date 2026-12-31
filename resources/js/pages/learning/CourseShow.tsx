import type { ProgressReasonData } from '@/types/learning';
import { CourseNews, ProgressReason, type CourseNewsData } from '@/components/learning/CourseUpdates';
import { CourseTierBadge } from '@/components/pm/PlanBadge';
import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl } from '@/lib/application-url';
import { Head, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import {
    CourseDetailExtraPanel, CourseEngagementActions, CourseDetailOverview, CourseDetailCurriculum,
    CourseDetailPracticePanel, CourseDetailResourcesPanel,
    CourseProviderCard, courseActionError,
} from '@/components/learning/CourseDetail';
import { isPmp } from '@/components/learning/courseDetailLabels';
import type { CatalogSettings } from '@/components/learning/catalogSettings';
import { CourseDetailCopy, hasOverview, hasResources } from '@/components/learning/CourseDetail';
import { CourseArt, CourseLink, CourseNav, CourseSurface, durationLabel } from '@/components/learning/CoursePrototype';
import type { CoursePracticeSettings, CourseResourceData, DemoCourseDetailData, CourseReview, OwnCourseReview, CourseCertificate } from '@/types/learning';
import { demoCourseHref } from '@/types/learning';
import { Flag } from 'lucide-react';
import { StaffReturnBar } from '@/components/learning/StaffReturnBar';

type CourseShowProps = {
    catalogSettings?: CatalogSettings;
    course: DemoCourseDetailData;
    isMember: boolean;
    isAuthenticated: boolean;
    writtenReviewCount?: number;
    eligible: boolean;
    enrolled: boolean;
    saved: boolean;
    recommended: boolean;
    recommendCount: number;
    memberTier: string;
    practice: CoursePracticeSettings;
    resources: CourseResourceData[];
    nextLesson?: number;
    completion?: {total:number;completed:number;percent:number;reason?:ProgressReasonData|null}|null;
    news?: CourseNewsData|null;
    certificate?: CourseCertificate | null;
    reviews?: CourseReview[];
    ratingDistribution?: number[];
    hasMoreReviews?: boolean;
    ownReview?: OwnCourseReview | null;
    staffReturn?: string | null;
};

export default function CourseShow({ staffReturn, catalogSettings, course, isMember, isAuthenticated, eligible, enrolled, saved, recommended, recommendCount, memberTier, practice, resources, nextLesson = 1, reviews = [], ratingDistribution = [], hasMoreReviews = false, writtenReviewCount, ownReview, certificate, completion, news }: CourseShowProps) {

    const [submitting, setSubmitting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [recommending, setRecommending] = useState(false);
    const [recommendError, setRecommendError] = useState('');
    // The page renders after navigation, so a link to the reviews is scrolled to once it exists.
    useEffect(() => {
        if (window.location.hash !== '#course-reviews') return;
        const frame = requestAnimationFrame(() => document.getElementById('course-reviews')?.scrollIntoView({block:'start'}));
        return () => cancelAnimationFrame(frame);
    }, [course.slug]);
    const [enrollmentError, setEnrollmentError] = useState('');
    const [saveError, setSaveError] = useState('');
    const actionLock = useRef(false);
    const canRead = isMember && enrolled && eligible;
    const memberView = isMember;
    const isAdmin = usePage<{ auth?: { user?: { is_admin?: boolean } | null } }>().props.auth?.user?.is_admin === true;
    const root = memberView ? '/dashboard/learning' : '/learning';
    const fromMyLearning = new URL(usePage().url, 'https://pmwaypoint.local').searchParams.get('from') === 'my-learning';
    const url = memberView ? `${root}/courses/${encodeURIComponent(course.slug)}` : demoCourseHref(course.slug);

    const enroll = () => {
        if (actionLock.current || !isMember || !eligible || enrolled) return;
        actionLock.current = true;
        setEnrollmentError(''); setSubmitting(true);
        router.post(applicationUrl(`${url}/enroll`), {}, {
            preserveScroll: true,
            onError: () => setEnrollmentError('Unable to enroll. Please check your membership and try again.'),
            onHttpException: response => { setEnrollmentError(courseActionError(response.status)); return false; },
            onNetworkError: () => { setEnrollmentError('Connection failed. Check your connection and try again.'); return false; },
            onFinish: () => { actionLock.current = false; setSubmitting(false); },
        });
    };
    const toggleSave = () => {
        if (actionLock.current || !isMember) return;
        actionLock.current = true;
        setSaveError(''); setSaving(true);
        router.visit(applicationUrl(`${demoCourseHref(course.slug)}/save`), {
            method: saved ? 'delete' : 'post',
            preserveScroll: true,
            onError: () => setSaveError('Unable to update your saved course. Please try again.'),
            onHttpException: response => { setSaveError(courseActionError(response.status)); return false; },
            onNetworkError: () => { setSaveError('Connection failed. Check your connection and try again.'); return false; },
            onFinish: () => { actionLock.current = false; setSaving(false); },
        });
    };
    const toggleRecommendation = () => {
        if (actionLock.current || !isMember) return;
        actionLock.current = true;
        setRecommendError(''); setRecommending(true);
        router.put(applicationUrl(`${demoCourseHref(course.slug)}/recommendation`), { recommended: !recommended }, {
            preserveScroll: true,
            preserveState: true,
            onError: () => setRecommendError('Unable to update your recommendation. Please try again.'),
            onHttpException: response => { setRecommendError(courseActionError(response.status)); return false; },
            onNetworkError: () => { setRecommendError('Connection failed. Check your connection and try again.'); return false; },
            onFinish: () => { actionLock.current = false; setRecommending(false); },
        });
    };

    const busy=submitting||saving||recommending;
    const lessonCount = `${course.lessons.length} ${course.lessons.length === 1 ? 'lesson' : 'lessons'}`;
    const requiredPlan = course.accessTier === 'pro' ? 'Pro' : 'Plus or Pro';
    const free = course.accessTier === 'free';
    const accessNote = canRead ? 'Your enrollment is active.'
        : isAdmin ? 'Staff preview: every lesson is open and nothing is saved.'
        : !isMember ? (free ? 'Join the community for free to enroll in this course.' : `Join PMwaypoint and choose ${requiredPlan} to access this course.`)
        : !eligible ? `${requiredPlan} access required.`
        : free ? `Free access to all lessons${course.certificateEnabled ? ' and the completion certificate' : ''}. No upgrade needed.`
        : 'Included with your membership.';
    const hasPractice = practice.enabled || !!course.presentation?.practice_examples?.length || course.lessons.some(lesson => lesson.hasPracticeScenario) || isPmp(course);
    const jumps = [
        ...(hasOverview(course) ? [['overview', 'About']] : []), ['curriculum', 'Curriculum'],
        ...(hasPractice ? [['practice', 'Practice']] : []),
        ['reviews', 'Reviews'],
        ...(course.presentation?.faq?.length ? [['questions', 'Q&A']] : []),
        ...(hasResources(course, resources, canRead) ? [['resources', 'Resources']] : []),
        ['provider', 'Provider'],
    ];
    return <CourseDetailCopy.Provider value={catalogSettings}><CourseSurface><Head title={course.title+' | PMwaypoint'}/><StaffReturnBar href={staffReturn}/><CourseNav root={root} active={fromMyLearning ? 'learning' : undefined}/>
        <section className={'co-coursehero '+(free?'mint':'violet')}><div className="co-hero-text"><div className="co-tags"><CourseTierBadge tier={course.accessTier}/>{course.category&&<span className="tag ink">{course.category}</span>}{course.level&&<span className="tag ink">{course.level}</span>}</div><h1>{course.title}</h1><p>{course.summary}</p><span className="tag co-hero-meta">{lessonCount}{course.minutes?' · '+durationLabel(course.minutes):''}</span></div><CourseArt src={course.coverUrl || catalogSettings?.fallback_cover} fallbackIcon={catalogSettings?.fallback_icon} topic={course.category} tier={course.accessTier} hero/></section>
        {canRead&&news&&<CourseNews news={news} finished={!!certificate}/>}
        <nav className="co-jump" aria-label="On this page">{jumps.map(([id,label])=><a key={id} href={'#course-'+id}>{label}</a>)}</nav>
        <div className="co-course-layout">
        <aside className="stack co-course-side">
            <section className="card co-panel co-course-access"><h2>{canRead ? (catalogSettings?.progress_title ?? 'Your progress') : (catalogSettings?.access_title ?? 'Start learning')}</h2>
                {canRead&&completion&&<><progress className="co-progress" value={completion.percent} max={100} aria-label="Course completion"/><p>{completion.completed} of {completion.total} lessons completed</p><ProgressReason reason={completion.reason} certificate={!!certificate}/></>}
                <p>{accessNote}</p>
                <div className="co-access-actions">
                    {!isAdmin&&(!isMember?<CourseLink to={isAuthenticated?'/join/step/2':'/login'} kind="btn co-access-main">{isAuthenticated?'Finish joining':'Enroll now'}</CourseLink>:!eligible?<CourseLink to="/membership?view=usage" kind="btn co-access-main">See plan &amp; usage</CourseLink>:!enrolled?<button type="button" className="btn co-access-main" disabled={busy||!course.lessons.length} onClick={enroll}>{submitting?'Enrolling…':free?'Enroll for free':'Enroll in course'}</button>:course.lessons.length?<CourseLink to={url+'/lessons/'+nextLesson} kind="btn co-access-main">Continue learning</CourseLink>:<p>No lessons available yet.</p>)}
                    {isMember&&<button type="button" className="btn outline" aria-pressed={saved} disabled={busy} onClick={toggleSave}>{saved?'Saved':'Save course'}</button>}
                    {!canRead&&course.lessons.length>0&&<CourseLink to={url+'/lessons/1'} kind="btn outline">Preview</CourseLink>}
                    {certificate&&<CourseLink to={root+'/certificates/'+encodeURIComponent(certificate.reference)} kind="btn outline">View certificate</CourseLink>}
                </div>
                {enrollmentError&&<p role="alert">{enrollmentError}</p>}{saveError&&<p role="alert">{saveError}</p>}
            </section>
            {course.certificateEnabled&&<section className="card co-panel"><h2>{catalogSettings?.certificate_title ?? 'Completion certificate'}</h2><p>{catalogSettings?.certificate_description ?? 'Complete the course requirements to earn a PMwaypoint course completion certificate, not a professional credential.'}</p></section>}
            <section className="card co-panel"><h2>{catalogSettings?.feedback_title ?? 'Course feedback'}</h2><CourseEngagementActions {...{course,isMember,saved,saving:busy,onSave:toggleSave,recommended,recommendCount,recommendationBusy:busy,onRecommend:toggleRecommendation,recommendGuestHref:isMember||isAdmin?undefined:isAuthenticated?'/join/step/2':'/login'}} hideSave hideRating/>{recommendError&&<p role="alert">{recommendError}</p>}
                {!isAdmin&&<div className="co-report"><p>Found a problem in this course? Tell us and our team will look into it.</p><CourseLink to={isMember?'/help-center/contact?'+new URLSearchParams({topic:'Courses & learning',subject:`Course issue: ${course.title}`.slice(0,100)}):'/help-center'} kind="btn outline"><Flag size={16} aria-hidden="true"/> Report an issue</CourseLink></div>}</section>
        </aside>
        <div className="stack co-course-main"><CourseDetailOverview course={course}/><CourseDetailCurriculum course={course} canRead={canRead} preview={isMember} previewAll={isAdmin} lessonRoot={root}/>{hasPractice&&<CourseDetailPracticePanel {...{course,practice,canRead,lessonRoot:root}}/>}<CourseDetailExtraPanel active="reviews" {...{course,practice,reviews,ratingDistribution,hasMoreReviews,writtenReviewCount,ownReview,canRead}} signedIn={isAuthenticated}/><CourseDetailExtraPanel active="questions" {...{course,practice}}/><CourseDetailResourcesPanel {...{course,resources,canRead}}/><CourseProviderCard course={course}/></div>
        </div>
    </CourseSurface></CourseDetailCopy.Provider>;
}
