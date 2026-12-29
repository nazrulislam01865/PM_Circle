import { Link } from '@inertiajs/react';
import { CalendarDays, Check, CheckCircle2, ChevronLeft, ChevronRight, Clock, Flame, Target } from 'lucide-react';
import { useState } from 'react';
import { SaveContentAction } from '@/components/community/SaveContentAction';
import { useDayRollover, WeekCalendar } from '@/components/growth/WeekCalendar';
import { applicationUrl } from '@/lib/application-url';
import { ScenarioImage } from './ScenarioImage';
import { useScenarioBookmark } from './useScenarioBookmark';

export type ChallengeDay = {
    date: string;
    weekday: string;
    number: number;
    today: boolean;
    slug: string | null;
    completed?: boolean;
    closed?: boolean;
};
export type MemberFeatured = {
    id: number;
    slug: string;
    title: string;
    summary: string;
    minutes?: number;
    published_at: string;
    cover_image_path?: string | null;
    difficulty?: string | null;
    topics?: string[] | null;
    viewer_completed?: boolean;
    viewer_score?: number | null;
    viewer_bookmarked?: boolean;
};

const utc = (date: string) => new Date(`${date}T00:00:00Z`);
const format = (date: string, options: Intl.DateTimeFormatOptions) =>
    utc(date).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });

/** What one day of the strip means to this member. */
export function dayState(day: ChallengeDay, today: string) {
    if (day.date > today) return { key: 'upcoming', label: 'Upcoming' };
    if (day.completed) return { key: 'done', label: 'Completed' };
    if (!day.slug) return { key: 'none', label: 'No challenge' };
    return day.closed ? { key: 'closed', label: 'Closed' } : { key: 'open', label: 'Available' };
}

/** Seven days ending today, with the whole month one tap away. */
export function ChallengeWeek({ title, todayLabel, days, href, personal = true }: {
    title: string;
    todayLabel: string;
    days: ChallengeDay[];
    href: (slug: string) => string;
    /** Signed-out visitors have no completions to show. */
    personal?: boolean;
}) {
    const [back, setBack] = useState(0);
    const [month, setMonth] = useState(false);
    const todayIndex = days.findIndex((day) => day.today);
    const today = days[todayIndex]?.date ?? '';
    const last = Math.max(0, todayIndex - back * 7);
    const shown = days.slice(Math.max(0, last - 6), last + 1);
    useDayRollover(today || undefined, 'week');

    return <section className="card gc-week" aria-label={title}>
        <header className="gc-panel-head">
            <div>
                <h2>{title}</h2>
                <span aria-live="polite">{!month && shown.length ? format(shown[shown.length - 1].date, { month: 'long', year: 'numeric' }) : ''}</span>
            </div>
            <div className="gc-week-nav">
                {back > 0 && !month && <button type="button" className="gc-week-today" onClick={() => setBack(0)}>{todayLabel}</button>}
                {!month && <button type="button" aria-label="Previous week" disabled={last <= 6} onClick={() => setBack(back + 1)}><ChevronLeft aria-hidden="true"/></button>}
                <button type="button" aria-label={month ? 'Show this week' : 'Show the month'} aria-expanded={month} onClick={() => setMonth(!month)}><CalendarDays aria-hidden="true"/></button>
                {!month && <button type="button" aria-label="Next week" disabled={back === 0} onClick={() => setBack(back - 1)}><ChevronRight aria-hidden="true"/></button>}
            </div>
        </header>
        {month
            ? <WeekCalendar title="" todayLabel={todayLabel} reload="week" personal={personal}
                days={days.map((day) => ({ date: day.date, number: day.number, today: day.today, done: Boolean(day.completed), closed: day.closed, href: day.slug ? applicationUrl(href(day.slug)) : null }))}/>
            : <>
                <ol className="gc-week-days">
                    {shown.map((day) => {
                        const state = dayState(day, today);
                        const body = <>
                            <small>{day.weekday}</small>
                            <b>{day.number}</b>
                            <i aria-hidden="true">{state.key === 'done' && <Check/>}</i>
                        </>;
                        const name = `${format(day.date, { month: 'long', day: 'numeric' })}: ${state.label}`;
                        const classes = `gc-day is-${state.key}${day.today ? ' is-today' : ''}`;
                        return <li key={day.date}>
                            {day.slug
                                ? <Link className={classes} href={applicationUrl(href(day.slug))} aria-label={name} aria-current={day.today ? 'date' : undefined}>{body}</Link>
                                : <span className={classes} role="img" aria-label={name}>{body}</span>}
                        </li>;
                    })}
                </ol>
                <p className="gc-week-key">
                    {personal && <span className="is-done">Completed</span>}
                    <span className="is-open">Available</span>
                    <span className="is-closed">Closed</span>
                </p>
            </>}
    </section>;
}

export function ChallengeProgress({ title, linkLabel, progress, labels, href }: {
    title: string;
    linkLabel: string;
    progress: { completed: number; average: number | null; streak: number };
    labels: { completed: string; average: string; streak: string };
    href: string | null;
}) {
    return <section className="card gc-progress" aria-label={title}>
        <header className="gc-panel-head">
            <h2>{title}</h2>
            {href && <Link href={applicationUrl(href)} className="link">{linkLabel}</Link>}
        </header>
        <dl className="gc-stats">
            <div>
                <dt><CheckCircle2 aria-hidden="true"/>{labels.completed}</dt>
                <dd>{progress.completed}</dd>
            </div>
            <div>
                <dt><Target aria-hidden="true"/>{labels.average}</dt>
                <dd>{progress.average ?? '—'}{progress.average !== null && <small>/ 10</small>}</dd>
                {progress.average !== null && <dd className="gc-meter" aria-hidden="true"><span style={{ width: `${Math.min(100, Math.max(0, progress.average * 10))}%` }}/></dd>}
            </div>
            <div className="is-streak">
                <dt><Flame aria-hidden="true"/>{labels.streak}</dt>
                <dd>{progress.streak}<small>{progress.streak === 1 ? 'day' : 'days'}</small></dd>
            </div>
        </dl>
    </section>;
}

export function ChallengeToday({ label, startLabel, featured, href, canInteract, onJoin }: {
    label: string;
    startLabel: string;
    featured: MemberFeatured;
    href: string;
    canInteract: boolean;
    onJoin: (action: string) => void;
}) {
    const saved = Boolean(featured.viewer_bookmarked);
    const bookmark = useScenarioBookmark(featured.id, saved, canInteract, onJoin);
    const done = Boolean(featured.viewer_completed);
    const link = applicationUrl(href);
    const date = new Date(featured.published_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Dhaka' });

    // No cover, no picture box: an empty frame would only push the challenge down the page.
    return <section className={`gc-today${done ? ' is-done' : ''}${featured.cover_image_path ? '' : ' is-plain'}`} aria-label={label}>
        {featured.cover_image_path && <Link href={link} className="gc-today-art" tabIndex={-1} aria-hidden="true">
            <ScenarioImage scenario={{ ...featured, topics: featured.topics ?? [] }} loading="lazy"/>
        </Link>}
        <div className="gc-today-copy">
            <p className="gc-today-label">
                <span>{label} · {date}</span>
                {done && <span className="tag green"><Check aria-hidden="true"/>Completed{featured.viewer_score != null ? ` · ${featured.viewer_score} pts` : ''}</span>}
            </p>
            <h2><Link href={link}>{featured.title}</Link></h2>
            <p className="gc-today-summary">{featured.summary}</p>
            <p className="gc-today-meta">
                {featured.topics?.[0] && <span>{featured.topics[0]}</span>}
                {featured.difficulty && <span>{featured.difficulty}</span>}
                {Boolean(featured.minutes) && <span><Clock aria-hidden="true"/>{featured.minutes} min</span>}
            </p>
        </div>
        <div className="gc-today-actions">
            <Link className="btn" href={link}>{done ? 'View response & feedback' : startLabel}</Link>
            <SaveContentAction saved={saved} busy={bookmark.busy} onToggle={bookmark.toggle} subject="scenario" className="icon gc-save"/>
        </div>
        {bookmark.error && <p role="alert">{bookmark.error}</p>}
    </section>;
}
