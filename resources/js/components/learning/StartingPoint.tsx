import { applicationUrl } from '@/lib/application-url';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from '@inertiajs/react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { requestKey } from '@/lib/request-key';
import type { DemoCourseData } from '@/types/learning';
import type { CatalogSettings } from './catalogSettings';

const FEATURE = 'course_starting_point';
const GOALS = ['Understand the fundamentals', 'Improve practical project skills', 'Prepare for an exam or certification', 'Advance my career'];
const HOURS = [1, 2, 3, 5, 10];
const DEFAULTS = { level: '', topic: '', goal: '', weekly_hours: '', access: '' };
type Preferences = typeof DEFAULTS;
type Recommendation = { slug: string; reason: string };
type Receipt = { request_id: string; feature: string; status: string; code?: string; credits_charged?: number; result?: { recommendations: Recommendation[] } };
const pending = (receipt: Receipt | null) => !!receipt && (['queued', 'reserved', 'running', 'provider_status_unknown'].includes(receipt.status) || (receipt.status === 'completed' && !receipt.result));
const choices = (values: string[]) => values.map(value => ({ value, label: value }));

class RequestError extends Error {
    constructor(message: string, readonly status: number, readonly code?: string) { super(message); }
}
async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await fetch(applicationUrl(path), {
        ...options, credentials: 'same-origin', cache: 'no-store',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '', ...options.headers },
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw new RequestError(data?.message ?? 'The recommendation service is unavailable. Please try again.', response.status, data?.code);
    return data as T;
}

export function StartingPoint({ courses, courseHref, settings, isMember, levels, topics }: {
    courses: DemoCourseData[]; courseHref: (slug: string) => string; settings: CatalogSettings; isMember: boolean; levels: string[]; topics: string[];
}) {
    const formId = useId();
    const [open, setOpen] = useState(false);
    const [preferences, setPreferences] = useState<Preferences>(DEFAULTS);
    const [receipt, setReceipt] = useState<Receipt | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [maxCredits, setMaxCredits] = useState(1);
    const [priceConfirmation, setPriceConfirmation] = useState(false);
    const [uncertainSubmission, setUncertainSubmission] = useState(false);
    const [pollAttempt, setPollAttempt] = useState(0);
    const request = useRef<string | null>(null);
    const sending = useRef(false);
    const waiting = pending(receipt);
    const preferencesComplete = Object.values(preferences).every(value => value !== '');
    const receiptId = receipt?.request_id;
    const result = receipt?.result;
    const recommendations = result?.recommendations.flatMap(item => {
        const course = courses.find(course => course.slug === item.slug);
        return course ? [{ course, reason: item.reason }] : [];
    }) ?? [];

    useEffect(() => {
        if (!open || !receiptId || !waiting) return;
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        let count = 0;
        const poll = async () => {
            try {
                const next = await api<Receipt>(`/ai/requests/${encodeURIComponent(receiptId)}`, { signal: controller.signal });
                if (controller.signal.aborted) return;
                if (next.feature !== FEATURE) throw new Error('Unexpected recommendation response.');
                setReceipt(next);
                setError('');
                if (pending(next)) {
                    if (++count < 60) timer = setTimeout(poll, 3000);
                    else setError('Still processing. Use Check status to continue checking your existing request.');
                }
            } catch {
                if (!controller.signal.aborted) setError('Unable to check the recommendation. Use Check status to try again.');
            }
        };
        void poll();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [open, receiptId, waiting, pollAttempt]);

    function update(field: keyof Preferences, value: string) {
        setPreferences(previous => ({ ...previous, [field]: value }));
        setError('');
        if (receipt && ['failed', 'cancelled'].includes(receipt.status)) setReceipt(null);
        request.current = null;
    }

    function startAgain() {
        setPreferences(DEFAULTS);
        setReceipt(null); setError(''); setMaxCredits(1); setPriceConfirmation(false); setUncertainSubmission(false); request.current = null;
    }

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (sending.current || waiting || result || !preferencesComplete) return;
        if (!isMember) { setError('Log in to get an AI course recommendation.'); return; }
        sending.current = true; setBusy(true); setError(''); setReceipt(null);
        try {
            request.current ??= requestKey();
            const next = await api<Receipt>('/ai/requests', { method: 'POST', body: JSON.stringify({
                feature: FEATURE, client_request_key: request.current,
                subject: { starting_point: { ...preferences, weekly_hours: Number(preferences.weekly_hours) } },
                accepted_max_credits: maxCredits,
            }) });
            if (next.feature !== FEATURE || !next.request_id) throw new Error('Unexpected recommendation response.');
            request.current = null; setUncertainSubmission(false); setMaxCredits(1); setPriceConfirmation(false); setReceipt(next);
        } catch (failure) {
            if (failure instanceof RequestError && ((failure.status >= 400 && failure.status < 500 && failure.status !== 408) || !!failure.code)) {
                request.current = null; setUncertainSubmission(false);
                if (failure.code === 'PRICE_CHANGED') {
                    try {
                        const offer = await api<{ features: { code: string; credit_tariff: number }[] }>('/ai/features');
                        const feature = offer.features.find(item => item.code === FEATURE);
                        if (!feature || !Number.isSafeInteger(feature.credit_tariff) || feature.credit_tariff < 0) throw new Error('Recommendation pricing unavailable.');
                        setMaxCredits(feature.credit_tariff); setPriceConfirmation(true);
                        setError('The credit price changed. Review the new price before continuing.');
                    } catch { setError('Recommendation pricing is unavailable. Please try again later.'); }
                } else if (failure.code === 'NOT_ENTITLED') setError('AI recommendations are available with an eligible Plus or Pro membership.');
                else setError(failure.message);
            } else {
                // An ambiguous network response may already have admitted a request. Retry the same UUID and preferences.
                setUncertainSubmission(true); setError('Unable to confirm the request. Retry to check the same submission without creating a duplicate.');
            }
        } finally { sending.current = false; setBusy(false); }
    }

    const disabled = busy || waiting || uncertainSubmission;
    const failureMessage = receipt?.code === 'COURSE_CATALOG_CHANGED' ? 'The course catalog changed. Please request a fresh recommendation.'
        : receipt?.code === 'NO_MATCHING_COURSES' ? 'No published courses match your selections. Try changing a filter.'
        : 'The AI recommendation could not be completed. Please try again.';

    return <Dialog open={open} onOpenChange={setOpen}>
        <section className="pm-learn-v3-starting" aria-labelledby="pm-learn-start-title">
            <div className="pm-learn-v3-start-copy"><h2 id="pm-learn-start-title">{settings.starting_title}</h2><p>{settings.starting_description}</p></div>
            <DialogTrigger asChild><button type="button" className="pm-guide-button">{settings.starting_button}</button></DialogTrigger>
        </section>
        <DialogContent className={`pm-starting-point-dialog pm-guide-public-shell${result ? ' pm-starting-point-dialog--results' : ''}`} showCloseButton={false}>
            <DialogHeader className="pm-starting-point-header">
                <DialogTitle>{result ? 'Your starting point' : settings.starting_title}</DialogTitle>
                <DialogDescription>{result ? 'Recommended courses based on your selections.' : 'Tell us what you want to learn and how much time you can set aside.'}</DialogDescription>
            </DialogHeader>
            <div className="pm-starting-point-body">
                {result ? <div className="pm-starting-point-results" role="status">
                    {recommendations.length ? recommendations.map(({ course, reason }) => <article className="pm-starting-point-result" key={course.slug}>
                        <div className="pm-learn-v3-badges"><span className="pm-learn-v3-meta">{course.level}</span><span className={`pm-learn-v3-pill ${course.accessTier === 'free' ? 'is-free' : 'is-paid'}`}>{course.accessTier === 'free' ? 'Free' : 'Paid'}</span></div>
                        <h3>{course.title}</h3><p>{reason}</p>
                        <Link href={applicationUrl(courseHref(course.slug))} className="pm-guide-button is-outline" onClick={() => setOpen(false)}>View details</Link>
                    </article>) : <p>These courses are no longer in the current catalog. Refresh the page and try again.</p>}
                </div> : <form id={formId} className="pm-starting-point-form" onSubmit={submit}>
                    <AdminChoice id="starting-point-level" label="Career level" value={preferences.level} options={[{ value: 'all', label: 'All levels' }, ...choices(levels.filter(level => level !== 'all'))]} onChange={value => update('level', value)} placeholder="Select career level" required disabled={disabled}/>
                    <AdminChoice id="starting-point-topic" label="Topic" value={preferences.topic} options={[{ value: 'all', label: 'All topics' }, ...choices(topics.filter(topic => topic !== 'All topics' && topic !== 'all'))]} onChange={value => update('topic', value)} placeholder="Select topic" required disabled={disabled}/>
                    <AdminChoice id="starting-point-goal" label="Learning goal" value={preferences.goal} options={choices(GOALS)} onChange={value => update('goal', value)} placeholder="Select learning goal" required disabled={disabled}/>
                    <AdminChoice id="starting-point-time" label="Study time per week" value={preferences.weekly_hours} options={HOURS.map(hours => ({ value: String(hours), label: `${hours} ${hours === 1 ? 'hour' : 'hours'}` }))} onChange={value => update('weekly_hours', value)} placeholder="Select study time" required disabled={disabled}/>
                    <AdminChoice id="starting-point-access" label="Access" value={preferences.access} options={[{ value: 'all', label: 'All courses' }, { value: 'free', label: 'Free courses' }, { value: 'paid', label: 'Paid courses' }]} onChange={value => update('access', value)} placeholder="Select access" required disabled={disabled}/>
                    {waiting && <div className="pm-starting-point-status" aria-live="polite"><p>{receipt?.status === 'provider_status_unknown' ? 'The provider outcome is being reconciled.' : 'Finding suitable courses…'}</p><button type="button" className="pm-guide-button is-outline" onClick={() => { setError(''); setPollAttempt(attempt => attempt + 1); }}>Check status</button></div>}
                    {receipt && ['failed', 'cancelled'].includes(receipt.status) && !error && <p className="pm-starting-point-error" role="alert">{failureMessage}</p>}
                    {error && <p className="pm-starting-point-error" role="alert">{error}</p>}
                    {!isMember && error && <Link href={applicationUrl("/login")} className="pm-guide-button is-outline" onClick={() => setOpen(false)}>Log in</Link>}
                </form>}
            </div>
            <DialogFooter className="pm-starting-point-actions">
                <button type="button" className="pm-guide-button is-outline pm-starting-point-close" onClick={() => setOpen(false)}>Close</button>
                {result ? <button type="button" className="pm-guide-button" onClick={startAgain}>Start again</button> : !waiting && <button type="submit" form={formId} className="pm-guide-button" disabled={busy || !preferencesComplete} title={`Up to ${maxCredits} AI ${maxCredits === 1 ? 'credit' : 'credits'}`} aria-label={`Get AI recommendation, up to ${maxCredits} AI ${maxCredits === 1 ? 'credit' : 'credits'}`}>{busy ? 'Submitting…' : uncertainSubmission ? 'Retry request' : priceConfirmation ? `Get AI recommendation · ${maxCredits} credits` : 'Get AI recommendation'}</button>}
            </DialogFooter>
        </DialogContent>
    </Dialog>;
}
