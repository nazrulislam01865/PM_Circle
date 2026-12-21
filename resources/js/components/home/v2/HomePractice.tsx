import { BookOpen, Users, Target, Pencil, MessageSquare } from 'lucide-react';
import { demoCourseHref, type DemoCourseData } from '@/types/learning';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { HomeAction } from './HomeUi';

export function HomeResume({ href }: { href: string }) {
    return (
        <section className="gr-band gr-career">
            <div className="gr-wrap gr-two">
                <div>
                    <span className="gr-tag mint">AI Resume Builder</span>
                    <h2>Make your experience easier to see.</h2>
                    <p>
                        You’ve done real work. Putting it into clear words
                        shouldn’t be the hardest part. Start from your
                        PMwaypoint profile or import an existing résumé.
                    </p>
                    <ul>
                        <li>
                            Review one responsibility or achievement at a time.
                        </li>
                        <li>
                            Keep the original, edit the suggestion, or apply it
                            yourself.
                        </li>
                        <li>
                            Choose whether a change updates the résumé, your
                            profile, or both.
                        </li>
                    </ul>
                    <div className="gr-actions">
                        <HomeAction primary href={href}>
                            Explore Resume Builder
                        </HomeAction>
                        <HomeAction className="gr-text" href="/register">
                            Create a free profile
                        </HomeAction>
                    </div>
                    <p className="gr-small">
                        Compare plans to see what’s included in AI review.
                    </p>
                </div>
                <article className="gr-box">
                    <img
                        loading="lazy"
                        src="/images/home/growth/resume-builder.webp"
                        alt="Reviewing a printed résumé alongside a laptop"
                    />
                    <div className="gr-row">
                        <Pencil />
                        <div>
                            <h3>One bullet, clearer wording</h3>
                            <small>Project Coordinator · Example</small>
                        </div>
                    </div>
                    <div className="gr-compare">
                        <div>
                            <b>Current</b>
                            <p>
                                Responsible for preparing weekly project updates
                                for three teams.
                            </p>
                        </div>
                        <div>
                            <b>AI suggestion</b>
                            <p>
                                Prepared weekly project updates for three teams.
                            </p>
                        </div>
                    </div>
                    <small>
                        Same work. Same facts. The choice to apply it is yours.
                    </small>
                </article>
            </div>
        </section>
    );
}

export function HomeAiPractice() {
    const { available } = usePageVisibility();
    return (
        <section className="gr-band gr-career gr-soft">
            <div className="gr-wrap gr-two">
                <div>
                    <span className="gr-tag mint">AI Interview Prep</span>
                    <h2>Practise before the real interview.</h2>
                    <p>
                        It’s one thing to know what you did. It’s another to
                        explain it clearly under pressure. Rehearse for a role,
                        answer by voice or text, and see what to improve before
                        you try again.
                    </p>
                    <ul>
                        <li>
                            Use a job description to focus your preparation.
                        </li>
                        <li>
                            Get feedback on your examples, not on your accent.
                        </li>
                    </ul>
                    {available('/interview-preparation') ? (
                        <HomeAction primary href="/interview-preparation">
                            Explore Interview Prep
                        </HomeAction>
                    ) : (
                        <a className="gr-btn" href="#interview-example">
                            Explore Interview Prep
                        </a>
                    )}
                    <p className="gr-small">
                        Try a free practice question in the product preview.
                    </p>
                </div>
                <article className="gr-box gr-interview" id="interview-example">
                    <img
                        loading="lazy"
                        src="/images/home/growth/interview-prep.webp"
                        alt="Practising an interview answer"
                    />
                    <div className="gr-row">
                        <MessageSquare />
                        <div>
                            <h3>Try thinking this one through</h3>
                            <small>Practice question · Project delivery</small>
                        </div>
                    </div>
                    <blockquote>
                        “Tell me about a time a deadline was at risk. What did
                        you do personally, and what changed?”
                    </blockquote>
                    <details>
                        <summary>See coaching feedback</summary>
                        <p>
                            If your answer starts with “We saved the deadline,”
                            name your own action next. What did you decide, who
                            did you involve, and how did you know it helped?
                        </p>
                    </details>
                </article>
            </div>
        </section>
    );
}

export type HomeCoursePreview = Pick<DemoCourseData,
    'title' | 'summary' | 'minutes' | 'thumbnail' | 'coverUrl' | 'accessTier' | 'lessonCount'
>;

function duration(minutes: number) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return hours ? `${hours} hr${rest ? ` ${rest} min` : ''}` : `${minutes} min`;
}

export function HomeCourses({
    courses,
    empty,
}: {
    courses: (HomeCoursePreview & { slug?: string })[];
    empty: string;
}) {
    const { available } = usePageVisibility();
    const live = courses
        .filter((course) => !course.slug || available(demoCourseHref(course.slug)))
        .slice(0, 3);
    return (
        <section className="gr-band gr-career" id="courses">
            <div className="gr-wrap">
                <div className="gr-line">
                    <div>
                        <span className="gr-tag mint">Courses</span>
                        <h2>Learn something you can use this week.</h2>
                        <p>
                            Read a short lesson, practise one skill, and come
                            back where you left off.
                            <br />
                            No long video to finish first.
                        </p>
                    </div>
                    <HomeAction href="/learning">Browse all courses</HomeAction>
                </div>
                {live.length ? (
                    <div className="gr-three gr-catalog">
                        {live.map((course, i) => {
                            const Icon = [BookOpen, Users, Target][i];
                            const free = course.accessTier === 'free';
                            return (
                                <article
                                    key={course.slug ?? course.title}
                                    className="gr-box gr-course"
                                >
                                    <div className="gr-art" aria-hidden="true">
                                        <Icon />
                                    </div>
                                    <div className="gr-line">
                                        <Icon aria-hidden="true" className={free ? 'gr-free-icon' : undefined} />
                                        <span
                                            className={
                                                'gr-tag ' +
                                                (free ? 'mint' : 'grey')
                                            }
                                        >
                                            {course.accessTier}
                                        </span>
                                    </div>
                                    <small>
                                        {duration(course.minutes)}
                                        {course.lessonCount != null &&
                                            ' · ' +
                                                course.lessonCount +
                                                (course.lessonCount === 1
                                                    ? ' lesson'
                                                    : ' lessons')}
                                    </small>
                                    <h3>{course.title}</h3>
                                    <p>{course.summary}</p>
                                    {course.slug && (
                                        <HomeAction
                                            primary={free}
                                            href={demoCourseHref(course.slug)}
                                        >
                                            {free
                                                ? 'Start free course'
                                                : 'Preview course'}
                                        </HomeAction>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                ) : (
                    <p>{empty}</p>
                )}
                {live.length > 0 && (
                    <small className="gr-course-note">
                        Reading, quizzes and notes in courses you can access do not use AI credits.
                    </small>
                )}
            </div>
        </section>
    );
}
