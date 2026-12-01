import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import {
    CourseAccessCard, CourseDetailCurriculum, CourseDetailExtraPanel, CourseDetailHero,
    CourseDetailPracticePanel, CourseDetailResourcesPanel,
    CourseDetailOverview, CourseDetailTabs, CourseProviderCard, courseActionError, type CourseDetailTab,
} from '@/components/learning/CourseDetail';
import { CertificateCard } from '@/components/learning/CourseWorkspace';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import type { CoursePracticeSettings, CourseResourceData, DemoCourseDetailData, CourseReview, OwnCourseReview, CourseCertificate } from '@/types/learning';
import { demoCourseHref } from '@/types/learning';

type CourseShowProps = {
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
    certificate?: CourseCertificate | null;
    reviews?: CourseReview[];
    ownReview?: OwnCourseReview | null;
};

export default function CourseShow({ course, isMember, isAuthenticated, eligible, enrolled, saved, recommended, recommendCount, memberTier, practice, resources, nextLesson = 1, reviews = [], ownReview, certificate }: CourseShowProps) {
    const [activeSection, setActiveSection] = useState<CourseDetailTab>('overview');
    const [submitting, setSubmitting] = useState(false);
    const [saving, setSaving] = useState(false);
    const [recommending, setRecommending] = useState(false);
    const [recommendError, setRecommendError] = useState('');
    const [shareStatus, setShareStatus] = useState('');
    const [shareLink, setShareLink] = useState('');
    const shareTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const shareAttempt = useRef(0);
    useEffect(() => {
        setShareStatus('');
        setShareLink('');
        const reviewAnchor = window.location.hash === '#course-reviews';
        setActiveSection(reviewAnchor ? 'reviews' : 'overview');
        if (reviewAnchor) requestAnimationFrame(() => document.getElementById('course-reviews')?.scrollIntoView({block:'start'}));
        return () => {
            shareAttempt.current += 1;
            if (shareTimer.current !== null) clearTimeout(shareTimer.current);
        };
    }, [course.slug]);
    const [enrollmentError, setEnrollmentError] = useState('');
    const [saveError, setSaveError] = useState('');
    const actionLock = useRef(false);
    const canRead = isMember && enrolled && eligible;
    const memberView = usePage().url.split('?')[0].startsWith('/dashboard/learning/courses/');
    const isAdmin = usePage<{ auth?: { user?: { is_admin?: boolean } | null } }>().props.auth?.user?.is_admin === true;
    const root = memberView ? '/dashboard/learning' : '/learning';
    const url = memberView ? `${root}/courses/${encodeURIComponent(course.slug)}` : demoCourseHref(course.slug);

    const jump = (tab: CourseDetailTab) => {
        const target = document.getElementById(`course-${tab}`);
        if (!target) return;
        setActiveSection(tab);
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    };
    const enroll = () => {
        if (actionLock.current || !isMember || !eligible || enrolled) return;
        actionLock.current = true;
        setEnrollmentError(''); setSubmitting(true);
        router.post(`${url}/enroll`, {}, {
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
        router.visit(`${demoCourseHref(course.slug)}/save`, {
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
        router.put(`${demoCourseHref(course.slug)}/recommendation`, { recommended: !recommended }, {
            preserveScroll: true,
            preserveState: true,
            onError: () => setRecommendError('Unable to update your recommendation. Please try again.'),
            onHttpException: response => { setRecommendError(courseActionError(response.status)); return false; },
            onNetworkError: () => { setRecommendError('Connection failed. Check your connection and try again.'); return false; },
            onFinish: () => { actionLock.current = false; setRecommending(false); },
        });
    };
    const share = async () => {
        const attempt = ++shareAttempt.current;
        if (shareTimer.current !== null) clearTimeout(shareTimer.current);
        shareTimer.current = null;
        setShareStatus('');
        setShareLink('');
        // Share the public course URL, never the member-only workspace URL.
        const publicUrl = new URL(demoCourseHref(course.slug), window.location.origin).href;
        try {
            await navigator.clipboard.writeText(publicUrl);
            if (attempt !== shareAttempt.current) return;
            setShareStatus('Course link copied.');
            shareTimer.current = setTimeout(() => {
                setShareStatus('');
                shareTimer.current = null;
            }, 2500);
        } catch {
            if (attempt !== shareAttempt.current) return;
            setShareLink(publicUrl);
            setShareStatus('Select and copy the course link below.');
        }
    };

    return <PublicLayout siteLayout guideLayout active="/learning">
        <Head title={`${course.title} | Learn & Practice`} />
        <div className="pm-course-detail pm-guide-public-shell">
            <div className="pm-container pm-course-detail-inner">
                <nav className="pm-course-detail-breadcrumb" aria-label="Breadcrumb">
                    <Link href={memberView ? `${root}?tab=courses` : root}>Browse courses</Link><span aria-hidden="true">/</span>
                    <span aria-current="page">{course.title}</span>
                </nav>
                <div className="pm-course-detail-grid">
                    <CourseDetailHero course={course} catalogRoot={root} isMember={isMember} saved={saved} saving={saving || submitting || recommending} onSave={toggleSave} recommended={recommended} recommendCount={recommendCount} recommendationBusy={saving || submitting || recommending} onRecommend={toggleRecommendation} recommendError={recommendError} recommendGuestHref={isMember || isAdmin ? undefined : isAuthenticated ? '/join/step/2' : '/login'} onShare={share} shareStatus={shareStatus} shareLink={shareLink} saveError={saveError} />
                    <div className="pm-course-detail-main">
                        <CourseDetailTabs onChange={jump} active={activeSection === 'resources' && !(canRead && resources.length) ? 'overview' : activeSection} showResources={canRead && resources.length > 0} />
                        <CourseDetailOverview course={course} />
                        <CourseDetailCurriculum course={course} canRead={canRead} lessonRoot={root} />
                        <CourseDetailPracticePanel course={course} practice={practice} canRead={canRead} lessonRoot={root} />
                        <CourseDetailExtraPanel active="reviews" course={course} practice={practice} reviews={reviews} ownReview={ownReview} canRead={canRead} />
                        <CourseDetailExtraPanel active="questions" course={course} practice={practice} />
                        {canRead && resources.length > 0 && <CourseDetailResourcesPanel course={course} resources={resources} canRead={canRead} />}
                    </div>
                    <aside className="pm-course-detail-aside" aria-label="Course enrollment and provider">
                        <CourseAccessCard course={course} practice={practice} resources={resources} isMember={isMember} isAuthenticated={isAuthenticated} isAdmin={isAdmin}
                            eligible={eligible} enrolled={enrolled} memberTier={memberTier} submitting={submitting || saving || recommending} error={enrollmentError} lessonHref={course.lessons.length ? `${url}/lessons/${nextLesson}` : undefined} onEnroll={enroll} onViewCurriculum={() => jump('curriculum')} />
                        {certificate && <CertificateCard certificate={certificate} root={root} />}
                        <CourseProviderCard course={course} />
                    </aside>
                </div>
            </div>
        </div>
    </PublicLayout>;
}
