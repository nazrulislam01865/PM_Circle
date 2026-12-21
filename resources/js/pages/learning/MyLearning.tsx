import { Head } from '@inertiajs/react';
import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { CourseLink } from '@/components/learning/CoursePrototype';
import { LearningCourseCards, LearningEmpty, MyLearningFrame, MyLearningSurface } from '@/components/learning/MyLearningBody';
import { ReadingLibrary, type ReadingLibraryData } from '@/components/learning/ReadingLibrary';
import type { EnrolledCourse } from '@/types/learning';

export default function MyLearning({ courses, isMember, readingLibrary }: {
    courses: EnrolledCourse[];
    isMember: boolean;
    readingLibrary?: ReadingLibraryData | null;
}) {
    const { url } = usePage();
    const root = isMember ? '/dashboard/learning' : '/learning';
    const view = new URLSearchParams(url.split('?')[1] || '').get('view');
    const active = view === 'notes' ? 'notes' : view === 'done' ? 'done' : 'progress';
    const completed = (course: EnrolledCourse) => course.total > 0 && course.completed === course.total;
    const shown = courses.filter(course => active === 'done' ? completed(course) : !completed(course));
    return <MyLearningSurface>
        <Head title="My Learning"/>
        <MyLearningFrame root={root} view={isMember ? active : undefined}>
            {!isMember ? <section className="card co-panel"><h2>Sign in to see your learning</h2>
                <p>Your course progress and saved passages are private.</p><CourseLink to="/login" kind="btn">Sign in</CourseLink>
            </section> : active === 'notes' ? <ReadingLibrary data={readingLibrary} root={root}/>
                : !shown.length ? <LearningEmpty root={root} view={active}/>
                : active === 'done' ? shown.map(course => <section key={course.slug} className="card co-completed">
                    <div><b>{course.title}</b><p>All {course.total} {course.total === 1 ? 'lesson' : 'lessons'} complete</p></div>
                    <div className="rb-actions"><CourseLink to={root + '/courses/' + encodeURIComponent(course.slug)} kind="btn outline">Review course</CourseLink>
                        {course.certificate && <CourseLink to={root + '/certificates/' + encodeURIComponent(course.certificate)} kind="btn">View certificate</CourseLink>}</div>
                </section>)
                : <LearningCourseCards root={root} courses={shown.map(course => ({ ...course, enrolled: true, lessonCount: course.total, progress: course }))}/>}
        </MyLearningFrame>
    </MyLearningSurface>;
}
