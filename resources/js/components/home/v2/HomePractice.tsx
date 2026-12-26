import type { HomepagePresentation } from '@/types/homepage-presentation';
import { applicationUrl } from '@/lib/application-url';
import { BookOpen, Users, Target, Pencil, MessageSquare } from 'lucide-react';
import { demoCourseHref, type DemoCourseData } from '@/types/learning';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { CourseCoverImage } from '@/components/learning/CourseCoverImage';
import { HomeSlotIcon } from '@/components/home/HomeSlotIcon';
import { HomeAction } from './HomeUi';

export function HomeResume({ content }: { content: HomepagePresentation['resume'] }) {
    return (
        <section className="gr-band gr-career">
            <div className="gr-wrap gr-two">
                <div>
                    <span className="gr-tag mint">{content.eyebrow}</span>
                    <h2>{content.title}</h2>
                    <p>{content.description}</p>
                    <ul>{content.points.map((item, index) => <li key={index}>{item.label}</li>)}</ul>
                    <div className="gr-actions">
                        <HomeAction primary href={content.button_url}>{content.button_label}</HomeAction>
                        <HomeAction className="gr-text" href={content.secondary_url}>{content.secondary}</HomeAction>
                    </div>
                    <p className="gr-small">{content.note}</p>
                </div>
                <article className="gr-box">
                    <img
                        loading="lazy"
                        src={applicationUrl(content.image || '/images/home/growth/resume-builder.webp')}
                        alt={content.alt}
                    />
                    <div className="gr-row">
                        <HomeSlotIcon image={content.example_icon_image} fallback={Pencil} />
                        <div>
                            <h3>{content.example_heading}</h3>
                            <small>{content.example_caption}</small>
                        </div>
                    </div>
                    <div className="gr-compare">
                        <div>
                            <b>{content.before_label}</b>
                            <p>{content.before_text}</p>
                        </div>
                        <div>
                            <b>{content.after_label}</b>
                            <p>{content.after_text}</p>
                        </div>
                    </div>
                    <small>{content.example_note}</small>
                </article>
            </div>
        </section>
    );
}

export function HomeAiPractice({ content }: { content: HomepagePresentation['ai_features'] }) {
    const { available } = usePageVisibility();
    return (
        <section className="gr-band gr-career gr-soft">
            <div className="gr-wrap gr-two">
                <div>
                    <span className="gr-tag mint">{content.eyebrow}</span>
                    <h2>{content.title}</h2>
                    <p>{content.description}</p>
                    <ul>{content.points.map((item, index) => <li key={index}>{item.label}</li>)}</ul>
                    {available(content.button_url) ? (
                        <HomeAction primary href={content.button_url}>{content.button_label}</HomeAction>
                    ) : (
                        <a className="gr-btn" href="#interview-example">
                            {content.button_label}
                        </a>
                    )}
                    <p className="gr-small">{content.note}</p>
                </div>
                <article className="gr-box gr-interview" id="interview-example">
                    <img
                        loading="lazy"
                        src={applicationUrl(content.image || '/images/home/growth/interview-prep.webp')}
                        alt={content.alt}
                    />
                    <div className="gr-row">
                        <HomeSlotIcon image={content.example_icon_image} fallback={MessageSquare} />
                        <div>
                            <h3>{content.example_heading}</h3>
                            <small>{content.example_caption}</small>
                        </div>
                    </div>
                    <blockquote translate="no">{content.question}</blockquote>
                    <details>
                        <summary>{content.feedback_label}</summary>
                        <p>{content.feedback}</p>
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
    if (!hours) return <>{minutes} min</>;
    return rest ? <>{hours} hr {rest} min</> : <>{hours} hr</>;
}

export function HomeCourses({
    courses,
    content,
}: {
    courses: (HomeCoursePreview & { slug?: string })[];
    content: HomepagePresentation['courses'];
}) {
    const { available } = usePageVisibility();
    const live = courses
        .filter((course) => !course.slug || available(demoCourseHref(course.slug)))
        .slice(0, content.limit);
    return (
        <section className="gr-band gr-career" id="courses">
            <div className="gr-wrap">
                <div className="gr-line">
                    <div>
                        <span className="gr-tag mint">{content.eyebrow}</span>
                        <h2>{content.heading}</h2>
                        <p>{content.description}</p>
                    </div>
                    <HomeAction href={content.button_url}>{content.button_label}</HomeAction>
                </div>
                {live.length ? (
                    <div className="gr-three gr-catalog">
                        {live.map((course, i) => {
                            const Icon = [BookOpen, Users, Target][i % 3];
                            const free = course.accessTier === 'free';
                            return (
                                <article
                                    key={course.slug ?? course.title}
                                    className="gr-box gr-course"
                                >
                                    <div className="gr-art" aria-hidden="true">
                                        <HomeSlotIcon image={content.card_icons[i % content.card_icons.length]?.icon_image} fallback={Icon} />
                                        <CourseCoverImage src={course.coverUrl}/>
                                    </div>
                                    <div className="gr-line">
                                        <HomeSlotIcon image={content.card_icons[i % content.card_icons.length]?.icon_image} fallback={Icon} className={free ? 'gr-free-icon' : undefined} />
                                        <span
                                            className={
                                                'gr-tag ' +
                                                (free ? 'mint' : 'grey')
                                            }
                                        >
                                            {free ? 'Free' : course.accessTier === 'paid' ? 'Paid' : course.accessTier}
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
                                                ? content.free_label
                                                : content.preview_label}
                                        </HomeAction>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                ) : (
                    <p>{content.empty_message}</p>
                )}
                {live.length > 0 && (
                    <small className="gr-course-note">{content.note}</small>
                )}
            </div>
        </section>
    );
}
