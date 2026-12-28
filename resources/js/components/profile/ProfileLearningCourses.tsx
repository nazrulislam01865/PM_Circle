import { Link } from '@inertiajs/react';
import { CourseCoverImage } from '@/components/learning/CourseCoverImage';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { applicationUrl } from '@/lib/application-url';
import { courseLessonHref } from '@/types/learning';
import type { RowData } from './profileResumeFields';
import { BookOpen } from 'lucide-react';

export type ProfileCourse = {
    slug: string; title: string; category?: string | null; level?: string | null; coverUrl?: string | null; finished: boolean;
    /** Sent only to the owner of the profile. */
    progress?: { percent: number; completed: number; total: number; next: number; eligible: boolean };
};

const text = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value) : '';

/** Courses taken on PMwaypoint, followed by the courses the member added to the profile. */
export function ProfileCourseList({ courses, owner }: { courses: ProfileCourse[]; owner: boolean }) {
    const { available } = usePageVisibility();
    const root = owner ? '/dashboard/learning' : '/learning';
    const linked = available('/learning');
    return <ul className="profile-courses">{courses.map(course => {
        const progress = course.progress;
        const detail = root + '/courses/' + encodeURIComponent(course.slug);
        const target = progress?.total && progress.eligible && !course.finished ? courseLessonHref(root, course.slug, progress.next) : detail;
        return <li key={course.slug} className="profile-course">
            <span className="profile-course-cover" aria-hidden="true"><BookOpen/><CourseCoverImage src={course.coverUrl}/></span>
            <div className="profile-course-body">
                {linked ? <Link className="profile-course-title" href={applicationUrl(target)}>{course.title}</Link> : <span className="profile-course-title">{course.title}</span>}
                <small>{[course.category, course.level].filter(Boolean).join(' · ')}</small>
                {progress && progress.total > 0 && !course.finished && <div className="profile-course-progress">
                    <div className="bar" role="progressbar" aria-label={course.title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percent}><i style={{ width: progress.percent + '%' }}/></div>
                    <small>{progress.completed} of {progress.total} lessons</small>
                </div>}
            </div>
            <span className={'tag' + (course.finished ? ' green' : '')}>{course.finished ? 'Completed' : 'In progress'}</span>
        </li>;
    })}</ul>;
}

export function ProfileLearningCourses({ courses, recorded, shared, owner }: { courses: ProfileCourse[]; recorded: RowData[]; shared: boolean; owner: boolean }) {
    const { available } = usePageVisibility();
    const root = owner ? '/dashboard/learning' : '/learning';
    const linked = available('/learning');
    const others = recorded.filter(row => text(row.name).trim() !== '');
    return <>
        {shared && (courses.length > 0 || owner) && <section className="card" aria-label="Courses">
            <div className="between profile-courses-head"><h3>Courses</h3>
                {owner && courses.length > 0 && linked && <Link className="link" href={applicationUrl(root + '/my-learning')}>My Learning</Link>}</div>
            {courses.length === 0 ? <div className="profile-courses-empty"><p>You have not joined a course yet.</p>
                {linked && <Link className="btn outline" href={applicationUrl('/learning')}>Explore courses</Link>}</div>
                : <ProfileCourseList courses={courses} owner={owner}/>}
        </section>}
        {others.length > 0 && <section className="card" aria-label="Other courses and training">
            <h3>Other courses and training</h3>
            {others.map((row, index) => <div key={row.id ?? index} className="growth-profile-record"><strong>{text(row.name)}</strong>
                <p>{[text(row.provider), text(row.completion_month)].filter(Boolean).join(' · ')}</p></div>)}
        </section>}
    </>;
}
