import { Head } from '@inertiajs/react';
import { CourseLink, CourseSurface } from '@/components/learning/CoursePrototype';
import { LessonReading } from '@/components/learning/LessonReading';
import type { Annotation } from '@/components/learning/LessonWorkspaceTypes';
import { dateLocale } from '@/lib/i18n';
import { courseLessonHref, type CourseLesson } from '@/types/learning';

type Props = {
    course: { title: string; slug: string }; lesson: CourseLesson; note: string; annotations: Annotation[];
    earlier: { until: string | null; href: string; current: number | null } | null;
};

/** Read-only: the lesson as it was, so highlights on text that has since changed keep their meaning. */
export default function EarlierLesson({ course, lesson, note, annotations, earlier }: Props) {
    const root = '/dashboard/learning';
    const written = annotations.filter(item => item.body);
    return <CourseSurface><Head title={`${lesson.title} | ${course.title}`}/>
        <CourseLink to={`${root}/my-learning?view=notes`}>Back to highlights &amp; notes</CourseLink>
        <header className="co-reading-head"><div className="co-tags"><span className="tag">{course.title}</span><span className="tag ink">Earlier version</span></div><h1>{lesson.title}</h1></header>
        <section className="co-lesson-update" role="note" aria-label="About this version">
            <div>
                <p><strong>You are reading the earlier text of this lesson.</strong> {earlier?.current ? 'It was updated later. Your highlights stay here with the text they belong to.' : 'This lesson is no longer in the course. Your notes and highlights stay here.'}</p>
                {earlier?.until && <p className="small">Used until {new Date(earlier.until).toLocaleDateString(dateLocale('en-GB'), { day: 'numeric', month: 'long', year: 'numeric' })}</p>}
                <CourseLink to={earlier?.current ? courseLessonHref(root, course.slug, earlier.current) : `${root}/courses/${encodeURIComponent(course.slug)}`} kind="btn">{earlier?.current ? 'Open the current lesson' : 'Open the course'}</CourseLink>
            </div>
        </section>
        {(note.trim() !== '' || written.length > 0) && <section className="card co-panel"><h2>Your notes</h2>
            {note.trim() !== '' && <p className="co-news-note">{note}</p>}
            {written.map(item => <div key={item.id} className="co-annotation">{item.quote && <blockquote>{item.quote}</blockquote>}<p>{item.body}</p></div>)}
        </section>}
        <div className="pm-lesson-workspace pm-course-reader-tools pm-guide-public-shell pm-course-workspace">
            <LessonReading lesson={lesson} annotations={annotations} busy={false} activeAnnotationId={null}/>
        </div>
    </CourseSurface>;
}
