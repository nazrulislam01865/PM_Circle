import { X } from 'lucide-react';
import { useState } from 'react';
import { useAdminAccess } from '@/lib/admin-access';
import { Panel, SelectField, Switch } from './controls';
import { useStudioActions } from './NewsletterStudio';
import type { NewsletterSettings } from './types';

export type StepProps = {
    settings: NewsletterSettings;
    update: (changes: Partial<NewsletterSettings>) => void;
};
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const clock = (time: string) => {
    const [hour, minute] = time.split(':').map(Number);
    return `${String(hour % 12 || 12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
};
const calendar = (date: string) =>
    new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeZone: 'UTC',
    }).format(new Date(`${date}T00:00:00Z`));

function ScheduleBuilder({
    settings,
    update,
    timezones,
}: StepProps & { timezones: { value: string; label: string }[] }) {
    const [adding, setAdding] = useState(false);
    const [time, setTime] = useState('12:00');
    const [date, setDate] = useState('');
    const [error, setError] = useState('');
    const addTime = () => {
        if (!time) return setError('Choose a time.');
        if (settings.times.includes(time))
            return setError('That time is already in the list.');
        update({ times: [...settings.times, time].sort() });
        setAdding(false);
        setError('');
    };
    const addDate = () => {
        if (!date) return setError('Choose a date.');
        if (
            date <
            new Intl.DateTimeFormat('en-CA', {
                timeZone: settings.timezone,
            }).format(new Date())
        )
            return setError('Choose today or a later date.');
        if (settings.dates.includes(date))
            return setError('That date is already in the list.');
        update({ dates: [...settings.dates, date].sort() });
        setDate('');
        setError('');
    };
    return (
        <Panel>
            <div className="nl-row">
                <div>
                    <h3>Schedule builder</h3>
                    <p>
                        Pick weekly recurring days or specific calendar dates.
                    </p>
                </div>
                <div
                    className="nl-segmented"
                    role="group"
                    aria-label="Schedule type"
                >
                    {(
                        [
                            ['weekly', 'Weekly days'],
                            ['dates', 'Specific dates'],
                        ] as const
                    ).map(([value, label]) => (
                        <button
                            key={value}
                            type="button"
                            aria-pressed={settings.schedule_type === value}
                            onClick={() => {
                                setError('');
                                update({ schedule_type: value });
                            }}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>
            {settings.schedule_type === 'weekly' ? (
                <div>
                    <h4 className="nl-overline">Publish days</h4>
                    <div
                        className="nl-chips"
                        role="group"
                        aria-label="Publish days"
                    >
                        {days.map((day, index) => {
                            const on = settings.weekdays.includes(index + 1);
                            return (
                                <button
                                    key={day}
                                    type="button"
                                    aria-pressed={on}
                                    className={`nl-chip is-blue${on ? ' is-on' : ''}`}
                                    onClick={() =>
                                        update({
                                            weekdays: on
                                                ? settings.weekdays.filter(
                                                      (value) =>
                                                          value !== index + 1,
                                                  )
                                                : [
                                                      ...settings.weekdays,
                                                      index + 1,
                                                  ].sort(),
                                        })
                                    }
                                >
                                    {day}
                                </button>
                            );
                        })}
                    </div>
                    {!settings.weekdays.length && (
                        <p className="nl-error">
                            No day is selected, so nothing will be scheduled.
                        </p>
                    )}
                </div>
            ) : (
                <div>
                    <h4 className="nl-overline">Publish dates</h4>
                    <div className="nl-chips">
                        {settings.dates.map((value) => (
                            <span key={value} className="nl-slot">
                                {calendar(value)}
                                <button
                                    type="button"
                                    aria-label={`Remove ${calendar(value)}`}
                                    onClick={() =>
                                        update({
                                            dates: settings.dates.filter(
                                                (other) => other !== value,
                                            ),
                                        })
                                    }
                                >
                                    <X size={11} aria-hidden="true" />
                                </button>
                            </span>
                        ))}
                        {!settings.dates.length && <p>No dates yet.</p>}
                    </div>
                    <div className="nl-add">
                        <input
                            type="date"
                            className="nl-input"
                            aria-label="Publish date"
                            value={date}
                            onChange={(event) => {
                                setDate(event.target.value);
                                setError('');
                            }}
                        />
                        <button
                            type="button"
                            className="nl-button is-navy"
                            disabled={settings.dates.length >= 60}
                            onClick={addDate}
                        >
                            + Add Date
                        </button>
                    </div>
                </div>
            )}
            <hr />
            <div className="nl-columns">
                <div>
                    <div className="nl-row is-tight">
                        <h4 className="nl-overline">Publish time slots</h4>
                        {!adding && settings.times.length < 6 && (
                            <button
                                type="button"
                                className="nl-link"
                                onClick={() => setAdding(true)}
                            >
                                + Add slot
                            </button>
                        )}
                    </div>
                    <div className="nl-chips">
                        {settings.times.map((value) => (
                            <span key={value} className="nl-slot nl-mono">
                                {clock(value)}
                                {settings.times.length > 1 && (
                                    <button
                                        type="button"
                                        aria-label={`Remove ${clock(value)}`}
                                        onClick={() =>
                                            update({
                                                times: settings.times.filter(
                                                    (other) => other !== value,
                                                ),
                                            })
                                        }
                                    >
                                        <X size={11} aria-hidden="true" />
                                    </button>
                                )}
                            </span>
                        ))}
                    </div>
                    {adding && (
                        <div className="nl-add">
                            <input
                                type="time"
                                className="nl-input"
                                aria-label="New time slot"
                                value={time}
                                autoFocus
                                onChange={(event) => {
                                    setTime(event.target.value);
                                    setError('');
                                }}
                            />
                            <button
                                type="button"
                                className="nl-button is-navy"
                                onClick={addTime}
                            >
                                Add
                            </button>
                            <button
                                type="button"
                                className="nl-button"
                                onClick={() => {
                                    setAdding(false);
                                    setError('');
                                }}
                            >
                                Cancel
                            </button>
                        </div>
                    )}
                </div>
                <SelectField
                    label="Timezone"
                    overline
                    value={settings.timezone}
                    options={timezones}
                    onChange={(timezone) => update({ timezone })}
                />
            </div>
            {error && (
                <p className="nl-error" role="alert">
                    {error}
                </p>
            )}
        </Panel>
    );
}

function ManualNote() {
    const { can } = useAdminAccess();
    const { simulate, simulating } = useStudioActions();
    return (
        <Panel>
            <div className="nl-row">
                <div>
                    <h3>You start every article</h3>
                    <p>
                        Give AI a topic, or let it pick one. The draft waits in
                        the <b>Review Queue</b> for you to edit and approve.
                    </p>
                </div>
                {can('newsletter.create') && (
                    <button
                        type="button"
                        className="nl-button"
                        aria-disabled={simulating}
                        onClick={simulate}
                    >
                        Write an article
                    </button>
                )}
            </div>
        </Panel>
    );
}

export function ModeStep({
    settings,
    update,
    timezones,
}: StepProps & {
    timezones: { value: string; label: string }[];
}) {
    return (
        <>
            <div className="nl-step-heading">
                <h2>1. How articles are published</h2>
                <p>
                    Let AI publish on a schedule, or start each article
                    yourself.
                </p>
            </div>
            <div
                className="nl-modes"
                role="radiogroup"
                aria-label="Publishing mode"
            >
                {(
                    [
                        [
                            'auto',
                            'Recommended',
                            'Auto mode (scheduled)',
                            'AI finds news, writes it, adds a cover and publishes at the times you choose. Anything it is unsure about waits for your review.',
                        ],
                        [
                            'manual',
                            'On-demand',
                            'Manual mode (research & review)',
                            'You start each article. AI writes a draft, and it goes live only after you approve it.',
                        ],
                    ] as const
                ).map(([mode, tag, title, detail]) => (
                    <label
                        key={mode}
                        className={`nl-mode${settings.mode === mode ? ' is-on' : ''}`}
                    >
                        <input
                            type="radio"
                            name="newsletter-mode"
                            className="sr-only"
                            checked={settings.mode === mode}
                            onChange={() => update({ mode })}
                        />
                        <span className="nl-mode-top">
                            <small
                                className={
                                    mode === 'auto' ? 'is-blue' : undefined
                                }
                            >
                                {tag}
                            </small>
                            {settings.mode === mode && <em>Active</em>}
                        </span>
                        <strong>{title}</strong>
                        <span>{detail}</span>
                    </label>
                ))}
            </div>
            {settings.mode === 'auto' ? (
                <ScheduleBuilder
                    settings={settings}
                    update={update}
                    timezones={timezones}
                />
            ) : (
                <ManualNote />
            )}
            <Panel plain>
                <div className="nl-row">
                    <div className="nl-inline">
                        <div>
                            <h4>Max posts per day</h4>
                            <p>Counts automatic and manual articles together</p>
                        </div>
                        <div className="nl-counter">
                            <button
                                type="button"
                                aria-label="Fewer posts"
                                disabled={settings.max_posts_per_day <= 1}
                                onClick={() =>
                                    update({
                                        max_posts_per_day:
                                            settings.max_posts_per_day - 1,
                                    })
                                }
                            >
                                −
                            </button>
                            <output aria-live="polite">
                                {settings.max_posts_per_day}
                            </output>
                            <button
                                type="button"
                                aria-label="More posts"
                                disabled={settings.max_posts_per_day >= 6}
                                onClick={() =>
                                    update({
                                        max_posts_per_day:
                                            settings.max_posts_per_day + 1,
                                    })
                                }
                            >
                                +
                            </button>
                        </div>
                    </div>
                    <div className="nl-inline is-end">
                        <div>
                            <h4>Share deduplication memory</h4>
                            <p>Automatic articles skip topics you already covered yourself</p>
                        </div>
                        <Switch
                            label="Share deduplication memory"
                            checked={settings.share_memory}
                            onChange={(share_memory) =>
                                update({ share_memory })
                            }
                        />
                    </div>
                </div>
            </Panel>
        </>
    );
}
