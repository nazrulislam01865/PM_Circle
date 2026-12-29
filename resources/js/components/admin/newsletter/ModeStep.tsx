import { GenerationProgress, GenerationUsage } from '@/components/admin/ai/GenerationUsage';
import { router } from '@inertiajs/react';
import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { requestKey } from '@/lib/request-key';
import { api, errorText, followRun } from './api';
import { Panel, SelectField, Switch } from './controls';
import type { NewsletterSettings, Run } from './types';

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

function ManualDraft({ flush }: { flush: () => Promise<boolean> }) {
    const id = useId();
    const { can } = useAdminAccess();
    const [topic, setTopic] = useState('');
    const [angle, setAngle] = useState('');
    const [waiting, setWaiting] = useState(false);
    const [run, setRun] = useState<Run | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const key = useRef(requestKey());
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    async function generate() {
        if (busy) return;
        if (topic.trim().length < 8)
            return setError('Describe the topic in at least 8 characters.');
        setBusy(true);
        setError('');
        setRun(null);
        setWaiting(false);
        try {
            if (!(await flush()))
                throw new Error('Save your changes before generating.');
            const started = await api<{ run: number }>('/drafts', 'POST', {
                topic: topic.trim(),
                angle: angle.trim() || null,
                key: key.current,
            });
            const finished = await followRun(started.run, (current, stuck) => {
                if (!mounted.current) return false;
                setRun(current);
                setWaiting(stuck);
                return true;
            });
            if (finished) key.current = requestKey();
        } catch (failure) {
            if (mounted.current) setError(errorText(failure));
        }
        if (mounted.current) setBusy(false);
    }
    const message = !run
        ? ''
        : run.status === 'queued'
          ? waiting
              ? 'Still waiting. The editorial queue worker may not be running; see Pipeline readiness.'
              : 'Waiting for the editorial queue...'
          : run.status === 'running'
            ? 'Researching and writing...'
            : run.status === 'completed'
              ? 'The draft is ready in the Review Queue.'
              : '';
    return (
        <Panel>
            <div className="nl-field">
                <label htmlFor={`${id}-topic`}>Topic / headline idea</label>
                <input
                    id={`${id}-topic`}
                    className="nl-input"
                    maxLength={200}
                    placeholder="e.g. How mid-market ERP teams use AI copilots to cut go-live delays"
                    value={topic}
                    onChange={(event) => {
                        setTopic(event.target.value);
                        key.current = requestKey();
                    }}
                />
            </div>
            <div className="nl-field">
                <label htmlFor={`${id}-angle`}>Optional focus angle</label>
                <input
                    id={`${id}-angle`}
                    className="nl-input"
                    maxLength={500}
                    placeholder="e.g. Practical PMO risk governance and budget predictability"
                    value={angle}
                    onChange={(event) => {
                        setAngle(event.target.value);
                        key.current = requestKey();
                    }}
                />
            </div>
            <div className="nl-row">
                <p>
                    Drafts directly into <b>Review Queue</b> for human editing
                    &amp; approval.
                </p>
                {can('newsletter.create') && (
                    <button
                        type="button"
                        className="nl-button is-blue"
                        disabled={busy}
                        onClick={generate}
                    >
                        {busy
                            ? 'Generating...'
                            : 'Generate draft to Review Queue →'}
                    </button>
                )}
            </div>
            {busy ? (
                <GenerationProgress
                    title="Generating the draft"
                    queued={!run || run.status === 'queued'}
                    usage={run?.usage}
                    typical={60}
                />
            ) : (
                run && <GenerationUsage usage={run.usage} />
            )}
            {message && (
                <p className="nl-note" role="status">
                    {message}{' '}
                    {run?.status === 'completed' && run.issue_id && (
                        <button
                            type="button"
                            className="nl-link"
                            onClick={() =>
                                router.visit(
                                    applicationUrl(
                                        `/admin/newsletter/review?issue=${run.issue_id}`,
                                    ),
                                )
                            }
                        >
                            Open draft
                        </button>
                    )}
                </p>
            )}
            {(error || run?.status === 'failed') && (
                <p className="nl-error" role="alert">
                    {error || run?.message}
                </p>
            )}
        </Panel>
    );
}

export function ModeStep({
    settings,
    update,
    timezones,
    flush,
}: StepProps & {
    timezones: { value: string; label: string }[];
    flush: () => Promise<boolean>;
}) {
    return (
        <>
            <div className="nl-step-heading">
                <h2>1. Mode, schedule &amp; daily caps</h2>
                <p>
                    Choose automated scheduled publishing or on-demand manual
                    research drafts.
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
                            'Researches, deduplicates, writes, generates visual, and auto-publishes with safety confidence gate.',
                        ],
                        [
                            'manual',
                            'On-demand',
                            'Manual mode (research & review)',
                            'Enter a custom topic/angle anytime; AI drafts into the editable Review Queue for human approval.',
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
                <ManualDraft flush={flush} />
            )}
            <Panel plain>
                <div className="nl-row">
                    <div className="nl-inline">
                        <div>
                            <h4>Max posts per day</h4>
                            <p>Prevents auto + manual collision</p>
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
                            <p>Auto skips topics published manually</p>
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
