import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl } from '@/lib/application-url';
import { Head, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import {
    CourseDetailExtraPanel, CourseEngagementActions, CourseDetailOverview, CourseDetailCurriculum,
    CourseDetailPracticePanel, CourseDetailResourcesPanel,
    CourseProviderCard, courseActionError,
} from '@/components/learning/CourseDetail';
import type { CatalogSettings } from '@/components/learning/catalogSettings';
import { CourseDetailCopy } from '@/components/learning/CourseDetail';
import { CourseArt, CourseLink, CourseNav, CourseSurface, durationLabel, tierLabel } from '@/components/learning/CoursePrototype';
import type { CoursePracticeSettings, CourseResourceData, DemoCourseDetailData, CourseReview, OwnCourseReview, CourseCertificate } from '@/types/learning';
import { demoCourseHref } from '@/types/learning';

type CourseShowProps = {
    catalogSettings?: CatalogSettings;
    course: DemoCourseDetailData;
    isMember: boolean;
    isAuthenticated: boolean;
    eligible: boolean;
    enrolled: boolean;
    saved: boolean;
    recommended: boolean;
    recommendCount: number;
    memberTier: 'free' | 'plus' | 'pro';
    practice: CoursePracticeSettings;
    resources: CourseResourceData[];
    nextLesson?: number;
    completion?: {total:number;completed:number;percent:number}|null;
    certificate?: CourseCertificate | null;
    reviews?: CourseReview[];
    ratingDistribution?: number[];
    hasMoreReviews?: boolean;
    ownReview?: OwnCourseReview | null;
};

export default function CourseShow({ catalogSettings, course, isMember, isAuthenticated, eligible, enrolled, saved, recommended, recommendCount, memberTier, practice, resources, nextLesson = 1, reviews = [], ratingDistribution = [], hasMoreReviews = false, ownReview, certificate, completion }: CourseShowProps) {

    const [submitting, setSubmitting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [recommending, setRecommending] = useState(false);
    const [recommendError, setRecommendError] = useState('');
    useEffect(() => {
        let frame = 0;
        const openAnchor = () => {
            if (window.location.hash !== '#course-reviews') return;
            document.querySelector('details[data-course-extras]')?.setAttribute('open','');
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => document.getElementById('course-reviews')?.scrollIntoView({block:'start'}));
        };

        openAnchor();
        window.addEventListener('hashchange', openAnchor);
        return () => { cancelAnimationFrame(frame); window.removeEventListener('hashchange', openAnchor); };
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

    const units = new Map<string, {title:string;position:number}[]>();
    course.lessons.forEach((lesson, index)=>{
        const group=lesson.sectionTitle || 'Lessons';
        units.set(group, [...(units.get(group)??[]), {title:lesson.title, position:index+1}]);
    });
    const busy=submitting||saving||recommending;
    return <CourseDetailCopy.Provider value={catalogSettings}><CourseSurface><Head title={course.title+' | PMwaypoint'}/><CourseNav root={root} active={fromMyLearning ? 'learning' : undefined}/>
        <section className={'co-coursehero '+(course.accessTier==='free'?'mint':'violet')}><div><div className="co-tags"><span className="tag green">{tierLabel(course.accessTier)}</span>{course.level&&<span className="tag ink">{course.level}</span>}</div><h1>{course.title}</h1><p>{course.summary}</p><span className="tag">{course.lessons.length} {course.lessons.length===1?'lesson':'lessons'}{course.minutes?' · '+durationLabel(course.minutes):''}</span></div><CourseArt src={course.coverUrl || catalogSettings?.fallback_cover} fallbackIcon={catalogSettings?.fallback_icon} topic={course.category} tier={course.accessTier} hero/></section>
        <div className="co-detail"><div className="stack"><section className="card co-panel"><h2>{catalogSettings?.outcomes_title ?? 'What you’ll learn'}</h2>{course.objectives?.length?<ul className="co-outcomes">{course.objectives.map((o,i)=><li key={i}>{o}</li>)}</ul>:<p>{course.overview||course.summary}</p>}{course.presentation?.audience&&<><h3>{catalogSettings?.audience_title ?? 'Who it’s for'}</h3><p>{course.presentation.audience}</p></>}</section>
        <section className="card co-panel"><h2>{catalogSettings?.syllabus_title ?? 'Course syllabus'}</h2>{units.size?[...units].map(([name,lessons],i)=><details key={name} className="co-unit" open={i===0}><summary>{name}</summary><ol>{lessons.map(l=><li key={l.position}><div><b>{l.title}</b></div>{canRead?<CourseLink to={url+'/lessons/'+l.position}>Open lesson</CourseLink>:<span className="tag ink">Locked</span>}</li>)}</ol></details>):<p>{catalogSettings?.syllabus_empty ?? 'No lessons have been published yet.'}</p>}</section></div>
        <aside className="stack"><section className="card co-panel"><h2>{canRead ? (catalogSettings?.progress_title ?? 'Your progress') : (catalogSettings?.access_title ?? 'Start learning')}</h2>{canRead&&completion&&<><progress className="co-progress" value={completion.percent} max={100} aria-label="Course completion"/><p>{completion.completed} of {completion.total} lessons completed</p></>}{!eligible&&isMember&&<p>This course is not included in your current membership.</p>}<div className="rb-actions">{!canRead&&course.lessons.length>0&&<CourseLink to={url+'/lessons/1'} kind="btn outline">View lesson outline</CourseLink>}{isAdmin?<p>Published course preview</p>:!isMember?<CourseLink to={isAuthenticated?'/join/step/2':'/login'} kind="btn">{isAuthenticated?'Finish joining':'Sign in to enroll'}</CourseLink>:!eligible?<CourseLink to="/membership?view=usage" kind="btn">See plan &amp; usage</CourseLink>:!enrolled?<button type="button" className="btn" disabled={busy||!course.lessons.length} onClick={enroll}>{submitting?'Enrolling…':course.accessTier==='free'?'Enroll for free':'Enroll in course'}</button>:course.lessons.length?<CourseLink to={url+'/lessons/'+nextLesson} kind="btn">Continue learning</CourseLink>:<p>No lessons available yet.</p>}{isMember&&<button type="button" className="btn outline" disabled={busy} aria-pressed={saved} onClick={toggleSave}>{saved?'Saved ✓':'Save course'}</button>}</div>
        {enrollmentError&&<p role="alert">{enrollmentError}</p>}{saveError&&<p role="alert">{saveError}</p>}{certificate&&<CourseLink to={root+'/certificates/'+encodeURIComponent(certificate.reference)} kind="btn outline">View certificate</CourseLink>}</section>{course.certificateEnabled&&<section className="card co-panel"><h2>{catalogSettings?.certificate_title ?? 'Completion certificate'}</h2><p>{catalogSettings?.certificate_description ?? 'Complete the course requirements to earn a PMwaypoint course completion certificate, not a professional credential.'}</p></section>}
        <section className="card co-panel"><h2>{catalogSettings?.feedback_title ?? 'Course feedback'}</h2><CourseEngagementActions {...{course,isMember,saved,saving:busy,onSave:toggleSave,recommended,recommendCount,recommendationBusy:busy,onRecommend:toggleRecommendation,recommendGuestHref:isMember||isAdmin?undefined:isAuthenticated?'/join/step/2':'/login'}}/>{recommendError&&<p role="alert">{recommendError}</p>}</section></aside></div>
        <details className="co-extras" data-course-extras><summary>{catalogSettings?.extras_title ?? 'Reviews, resources and course details'}</summary><div className="stack"><CourseDetailOverview course={course}/><CourseDetailCurriculum course={course} canRead={canRead} lessonRoot={root}/><CourseProviderCard course={course}/><CourseDetailPracticePanel {...{course,practice,canRead,lessonRoot:root}}/><CourseDetailExtraPanel active="reviews" {...{course,practice,reviews,ratingDistribution,hasMoreReviews,ownReview,canRead}}/><CourseDetailExtraPanel active="questions" {...{course,practice}}/>{canRead&&resources.length>0&&<CourseDetailResourcesPanel {...{course,resources,canRead}}/>}</div></details>
    </CourseSurface></CourseDetailCopy.Provider>;
}
