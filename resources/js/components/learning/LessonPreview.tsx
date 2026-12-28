import { Head, router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl } from '@/lib/application-url';
import { courseLearningRoot, courseLessonHref, demoCourseHref, type CourseLesson, type CourseLessonProgress, type DemoCourseDetailData } from '@/types/learning';
import { CourseEngagementActions } from './CourseDetail';
import { CourseLink, CourseSurface } from './CoursePrototype';
import { CourseWorkspacePanel } from './CourseWorkspace';
import { LessonFormattedText } from './LessonFormattedText';
import { LessonGlossaryTable } from './LessonGlossaryTable';
import { LessonReading } from './LessonReading';
import { CueCards, KnowledgeCheck } from './LessonStudyCards';
import { LessonTakeawayTable } from './LessonTakeawayTable';
import { StaffReturnBar } from './StaffReturnBar';
import type { Cue, LessonFeedback, LessonQuestion } from './LessonWorkspaceTypes';

export type LessonPreviewProps = {
    course: Omit<DemoCourseDetailData, 'lessons'>; lesson: CourseLesson; progress: CourseLessonProgress; questions?: LessonQuestion[];
    takeawayLabels?: Record<string, string>; previewCards?: Cue[]; recommended?: boolean; recommendCount?: number; staffPreview?: boolean; staffReturn?: string | null;
};

/** The first lesson before enrolling, or any lesson for course staff. Answers can be tried, but nothing about the learner is saved. */
export function LessonPreview({ course, lesson, progress, questions = [], takeawayLabels, previewCards = [], recommended = false, recommendCount = 0, staffPreview = false, staffReturn }: LessonPreviewProps) {
    const position = lesson.position ?? 1;
    const root = courseLearningRoot(usePage().url);
    const detail = `${root}/courses/${encodeURIComponent(course.slug)}`;
    const base = `${demoCourseHref(course.slug)}/lessons/${position}`;
    const [choices, setChoices] = useState<Record<number, string>>({});
    const [feedback, setFeedback] = useState<Record<number, LessonFeedback>>({});
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [liking, setLiking] = useState(false);
    const video = lesson.video_url && /^https:\/\//i.test(lesson.video_url) ? lesson.video_url : null;
    const minutes = lesson.read_minutes ?? Math.max(1, Math.ceil(lesson.body.trim().split(/\s+/).filter(Boolean).length / 200));
    const tryIt = lesson.practice_scenario?.question || lesson.application || '';
    const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ block: 'start' });
    // The outline switches lessons in place; only a reader who had scrolled past the new lesson's start is moved up to it.
    useEffect(() => {
        const reader = document.querySelector('.co-lesson-preview');
        if (reader && reader.getBoundingClientRect().top < 0) reader.scrollIntoView({ block: 'start' });
    }, [position]);
    const check = async (question: LessonQuestion) => {
        setBusy('check'); setError('');
        try {
            const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
            const response = await fetch(applicationUrl(`${base}/check`), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': csrf, 'X-Requested-With': 'XMLHttpRequest' }, body: JSON.stringify({ lessonKey: lesson.key, question: question.id, option: choices[question.id] }) });
            if (!response.ok) throw new Error();
            const result = await response.json() as LessonFeedback;
            setFeedback(old => ({ ...old, [question.id]: result }));
        } catch {
            setError('Your answer could not be checked. Please try again.');
        } finally { setBusy(null); }
    };
    const like = () => router.put(applicationUrl(`${demoCourseHref(course.slug)}/recommendation`), { recommended: !recommended }, {
        preserveScroll: true, preserveState: true, onStart: () => setLiking(true), onFinish: () => setLiking(false),
    });
    const sections = [['lesson-reading', 'Reading'], ...(tryIt || previewCards.length ? [['lesson-practice', 'Practice']] : []), ...(questions.length ? [['lesson-quiz', 'Quiz']] : [])];
    const outline = <nav aria-label="Lesson outline">{progress.lessons.map(item => <div key={item.position} className={item.position === position ? 'is-current' : undefined}>
        {item.position === position ? <button type="button" className="co-current" aria-current="step" onClick={() => jump('lesson-reading')}>{item.position}. {item.title}</button>
            : <CourseLink keepScroll to={courseLessonHref(root, course.slug, item.position)}>{item.position}. {item.title}</CourseLink>}
        <small>{staffPreview || item.position === 1 ? 'Preview' : 'Locked'}</small>
    </div>)}</nav>;

    return <CourseSurface><Head title={`${lesson.title} | ${course.title}`}/><StaffReturnBar href={staffReturn}/><CourseLink to={detail}>Back to course</CourseLink>
        <header className="co-reading-head"><div className="co-tags"><span className="tag">{course.title}</span><span className="tag ink">Lesson {position} of {progress.total}</span><span className="tag green">{minutes} min</span><span className="tag ink">Preview lesson</span></div><h1>{lesson.title}</h1>{lesson.learning_outcome && <div><strong>By the end: </strong><LessonFormattedText text={lesson.learning_outcome}/></div>}</header>
        <div className="pm-lesson-workspace pm-course-reader-tools pm-guide-public-shell pm-course-workspace co-lesson-preview">
            <div className="co-reader">
                <aside aria-label="Course outline"><div className="co-outline card"><h2>Course outline · {position} / {progress.total}</h2>{outline}</div></aside>
                <details className="co-outline card co-reader-inline-outline"><summary>Course outline · {position} / {progress.total}</summary>{outline}</details>
                <div className="co-flow pm-course-lesson-main pm-lesson-main">
                    <nav className="co-section-links" aria-label="Sections in this lesson">{sections.map(([id, label]) => <button type="button" className="link" key={id} onClick={() => jump(id)}>{label}</button>)}</nav>
                    <LessonReading lesson={lesson} annotations={[]} activeAnnotationId={null} busy={false} error={notice} onAnnotation={() => setNotice('Enroll to save highlights and notes.')}
                        media={video || lesson.image_url ? <>{video && <video className="pm-course-lesson-video pm-lesson-player" src={video} controls preload="metadata" aria-label={`${lesson.title} video`}/>}{lesson.image_url && <img src={applicationUrl(lesson.image_url)} alt="" style={{ maxWidth: '100%' }}/>}</> : undefined}
                        onContinue={sections.length > 1 ? () => jump(sections[1][0]) : undefined}/>
                    <CourseWorkspacePanel className="pm-lesson-section"><h2>Key takeaways</h2><LessonTakeawayTable lesson={lesson} labels={takeawayLabels}/></CourseWorkspacePanel>
                    {!!lesson.glossary?.length && <CourseWorkspacePanel className="pm-lesson-section"><h2>Glossary</h2><LessonGlossaryTable entries={lesson.glossary}/></CourseWorkspacePanel>}
                    <div id="lesson-practice" className="co-preview-group">
                        {tryIt && <CourseWorkspacePanel className="pm-lesson-section"><h2>Try it yourself</h2><div className="pm-course-lesson-copy"><LessonFormattedText text={tryIt}/></div><p className="pm-learn-v3-meta">Enroll to save your practice notes.</p></CourseWorkspacePanel>}
                        {previewCards.length > 0 && <CueCards cards={previewCards} state={{}} reviewing={false} stopReview={() => {}} disabled={false} onRecord={() => Promise.resolve(true)}/>}
                    </div>
                    {questions.length > 0 && <div id="lesson-quiz" className="co-preview-group"><KnowledgeCheck preview questions={questions} feedback={feedback} choices={choices} select={(id, option) => setChoices(old => ({ ...old, [id]: option }))} check={question => void check(question)}
                        reset={() => { setChoices({}); setFeedback({}); return Promise.resolve(true); }} complete={() => {}} completed={false} busy={busy} error={error} nextHref="" nextLabel=""/></div>}
                    <CourseWorkspacePanel className="pm-lesson-section"><h2>Lesson comments</h2><label className="pm-guide-field-label" htmlFor="preview-comment">Your comment</label><textarea id="preview-comment" className="co-preview-comment" rows={3} disabled placeholder="Enroll to read and join the lesson discussion."/></CourseWorkspacePanel>
                    {!staffPreview && <CourseWorkspacePanel className="pm-lesson-section"><h2>Course feedback</h2><CourseEngagementActions course={course} isMember saved={false} saving={false} onSave={() => {}} hideSave hideRating recommended={recommended} recommendCount={recommendCount} recommendationBusy={liking} onRecommend={like}/><a className="co-report-link" href={applicationUrl('/help-center')}>Report an issue</a></CourseWorkspacePanel>}
                    <div className="co-preview-bar"><div><strong>{staffPreview ? 'Staff preview' : 'Preview only'}</strong><p>{staffPreview ? 'This is what learners read. Nothing you try here is saved.' : 'Enroll to track progress and earn a certificate.'}</p></div><CourseLink to={detail} kind="btn">{staffPreview ? 'Back to course' : 'View enrollment'}</CourseLink></div>
                </div>
            </div>
        </div>
    </CourseSurface>;
}
