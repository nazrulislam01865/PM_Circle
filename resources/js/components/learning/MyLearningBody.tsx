import { router, usePage } from '@inertiajs/react';
import { type ReactNode, useRef, useState } from 'react';
import type { DashboardShellData } from '@/types/dashboard';
import { applicationUrl } from '@/lib/application-url';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { courseLessonHref, demoCourseHref, type DemoCourseData } from '@/types/learning';
import { CourseIntro, CourseLink, CourseNav, CourseTile, LibraryTabs } from './CoursePrototype';

export type LearningView = 'progress' | 'saved' | 'done' | 'notes';
type LibraryProgress = { news?: { newLessons: number; updatedLessons: number } | null; percent: number; completed: number; total: number; next: number; eligible: boolean };
export type LibraryCourse = DemoCourseData & { progress?: LibraryProgress | null };

// The personal library keeps its Growth styles inside the shared member shell.
export function MyLearningSurface({ children }: { children: ReactNode }) {
    return <GrowthLayout mainClassName="pmw-prototype pm-course-reference pm-member-learning-page"><div className="co wrap section">{children}</div></GrowthLayout>;
}

export function MyLearningFrame({ root, view, children }: { root: string; view?: LearningView; children: ReactNode }) {
    const { memberShell } = usePage<{ memberShell?: DashboardShellData | null }>().props;
    return <div className="co-learning-library">
        <CourseIntro title="My Learning" description="Pick up a course, find your saved reading or revisit a finished lesson."/>
        {(!view || !memberShell) && <CourseNav root={root} active={view === 'notes' ? 'notes' : 'learning'}/>}
        {view && <LibraryTabs root={root} active={view}/>}
        {children}
    </div>;
}

const emptyCopy = {
    progress: ['No courses in progress', 'Enroll in a course and your next lesson will show here.'],
    saved: ['No courses saved yet', 'Tap Save course to find it here later.'],
    done: ['No completed courses yet', 'Finish the checks and lessons to earn your first certificate.'],
};

export function LearningEmpty({ root, view, laterPage }: { root: string; view: keyof typeof emptyCopy; laterPage?: boolean }) {
    const [heading, description] = emptyCopy[view];
    return <section className="card co-panel">
        <h2>{laterPage ? 'No courses on this page' : heading}</h2><p>{description}</p>
        <CourseLink to={root} kind="btn">Explore courses</CourseLink>
    </section>;
}

export function LearningCourseCards({ courses, root }: { courses: LibraryCourse[]; root: string }) {
    const { memberShell } = usePage<{ memberShell?: DashboardShellData | null }>().props;
    const lock = useRef(false);
    const [pending, setPending] = useState('');
    const [error, setError] = useState('');
    const toggle = (course: LibraryCourse) => {
        if (lock.current || memberShell?.featureAccess?.courseBrowse === false) return;
        lock.current = true;
        setPending(course.slug);
        setError('');
        router.visit(applicationUrl(demoCourseHref(course.slug) + '/save'), {
            method: course.saved ? 'delete' : 'post',
            preserveScroll: true,
            preserveState: true,
            onError: () => setError('Your saved courses could not be updated.'),
            onHttpException: () => { setError('Your saved courses could not be updated.'); return false; },
            onNetworkError: () => { setError('Connection unavailable. Please try again.'); return false; },
            onFinish: () => { lock.current = false; setPending(''); },
        });
    };

    return <>
        {error && <p role="alert">{error}</p>}
        <div className="co-catalog">{courses.map(course => {
            const detail = root + '/courses/' + encodeURIComponent(course.slug);
            const progress = course.progress ?? undefined;
            const canResume = Boolean(progress?.total && progress.eligible);
            const action = canResume ? progress?.percent === 100 ? 'Review course' : 'Continue learning'
                : course.enrolled && progress?.eligible === false ? 'Membership access required'
                : course.lessonCount === 0 ? 'View course' : course.accessTier === 'free' ? 'Start free course' : 'View course';
            const destination = canResume && progress ? courseLessonHref(root, course.slug, progress.next)
                : course.enrolled && progress?.eligible === false ? '/membership' : detail;
            return <CourseTile key={course.slug} course={course} library to={detail} action={action} actionTo={destination} progress={progress}
                extra={memberShell?.featureAccess?.courseBrowse !== false && <button type="button" className="btn outline" disabled={!!pending}
                    aria-pressed={course.saved} onClick={() => toggle(course)}>{pending === course.slug ? 'Saving…' : course.saved ? 'Saved ✓' : 'Save course'}</button>}/>;
        })}</div>
    </>;
}
