import { Link, router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useState } from 'react';

export type CalendarDay = { date: string; number: number; today: boolean; done: boolean; closed?: boolean; href: string | null };

/** The server builds days in this time zone, the one Daily Challenges are published in. */
const ZONE = 'Asia/Dhaka';
const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const at = (date: string) => new Date(`${date}T00:00:00Z`);
const monthName = (date: string) => at(date).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fullDay = (date: string) => at(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Fetch the calendar again when the date changes while the page is open. */
export function useDayRollover(today: string | undefined, reload: string) {
    useEffect(() => {
        let asked = false;
        const check = () => {
            if (asked || document.visibilityState === 'hidden' || !today) return;
            if (new Date().toLocaleDateString('en-CA', { timeZone: ZONE }) > today) {
                asked = true;
                router.reload({ only: [reload] });
            }
        };
        const timer = window.setInterval(check, 60_000);
        document.addEventListener('visibilitychange', check);
        return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', check); };
    }, [today, reload]);
}

/** A month calendar. Days arrive oldest first, as whole months ending with the current one. */
export function WeekCalendar({ title, todayLabel, days, reload, personal = true }: {
    title: string;
    todayLabel: string;
    days: CalendarDay[];
    /** The page prop to fetch again when the date changes while the page is open. */
    reload: string;
    personal?: boolean;
}) {
    const months = Array.from(new Set(days.map((day) => day.date.slice(0, 7))));
    // Counted back from the current month, so a new month opens by itself.
    const [back, setBack] = useState(0);
    const index = Math.max(0, months.length - 1 - back);
    const shown = days.filter((day) => day.date.startsWith(months[index] ?? '-'));
    const today = days.find((day) => day.today)?.date;
    useDayRollover(today, reload);

    return <div className="pm-calendar">
        {title && <h3>{title}</h3>}
        <div className="pm-calendar-head">
            <strong aria-live="polite">{shown[0] ? monthName(shown[0].date) : ''}</strong>
            <div className="pm-calendar-nav">
                {back > 0 && <button type="button" onClick={() => setBack(0)}>{todayLabel}</button>}
                <button type="button" aria-label="Previous month" title="Previous month" disabled={index === 0} onClick={() => setBack(back + 1)}><ChevronLeft aria-hidden="true"/></button>
                <button type="button" aria-label="Next month" title="Next month" disabled={back === 0} onClick={() => setBack(back - 1)}><ChevronRight aria-hidden="true"/></button>
            </div>
        </div>
        <div className="pm-calendar-grid">
            {weekdays.map((name) => <small key={name}>{name}</small>)}
            {shown[0] && Array.from({ length: at(shown[0].date).getUTCDay() }, (_, blank) => <span key={`blank-${blank}`} aria-hidden="true"/>)}
            {shown.map((day) => {
                const body = <>
                    <span>{day.number}</span>
                    {day.done ? <i className="is-done" role="img" aria-label="Completed"/> : day.href ? <i className={day.closed ? 'is-closed' : undefined}/> : null}
                </>;
                const shared = {
                    className: `pm-calendar-day${day.today ? ' is-today' : ''}${today && day.date > today ? ' is-future' : ''}`,
                    'aria-current': day.today ? ('date' as const) : undefined,
                };
                return day.href
                    ? <Link key={day.date} href={day.href} aria-label={`${fullDay(day.date)}: ${day.done ? 'Completed' : day.closed ? 'Closed' : 'Available'}`} {...shared}>{body}</Link>
                    : <span key={day.date} {...shared}>{body}</span>;
            })}
        </div>
        <p className="pm-calendar-key">{personal && <span><i className="is-done"/>Completed</span>}<span><i/>Available</span><span><i className="is-closed"/>Closed</span></p>
    </div>;
}
