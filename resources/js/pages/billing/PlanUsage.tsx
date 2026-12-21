import { applicationUrl } from '@/lib/application-url';
import { Head, Link, router } from '@inertiajs/react';
import { Crown, Plus, TrendingUp, ChartPie, RefreshCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { PmpAiRefillPanel } from '@/components/exam/PmpAiRefillPanel';
import '../../components/billing/launch-panels.css';
import '../../../css/pm-ai-overview.css';
import '../../../css/pm-member-plan-usage.css';
import { ProgressBar } from '@/components/pm/ProgressBar';

type HistoricalTerm = {plan_code?:string; starts_at?:string|null; ends_at?:string|null};
type Props = {
    refillEligible?: boolean;
    plan: { code: string; name: string; next_cycle_at: string | null; next_term: { name:string; starts_at:string; ends_at:string } | null; source: string; status: string; starts_at: string | null; ends_at: string | null; months: number | null; next_term_at: string | null };
    access: { examSimulator: boolean; pmp: boolean; resume: boolean; resumeAi?: boolean };
    creditUsage: { allocated: number; used: number; reserved: number; remaining: number; purchasedRemaining?: number; promotionalRemaining?: number };
    usage: { feature_code: string; tokens: number; credits: number; requests: number }[];
    periodStart: string; periodEnd: string; credits: { available: number; reserved: number }; examAttempts: number; interviewSessions: number; interviewEnabled: boolean;
    history?: {id:number; source:string; action:string; created_at:string; before:HistoricalTerm|null; after:HistoricalTerm|null}[];
    orders?: {id:number; uuid:string; product_type:string; amount_minor:number; currency:string; status:string; verified_at:string|null; reversed_at:string|null; created_at:string}[];
};
const fmt = (n?: number) => n === undefined ? '—' : Number(n).toLocaleString();
const dateFormat = new Intl.DateTimeFormat('en-GB', {dateStyle:'medium', timeZone:'Asia/Dhaka'});
const date = (raw?: string | null) => {
    if (!raw) return '—';
    let iso = raw.trim().replace(' ', 'T');
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) iso += 'T00:00:00Z';
    else if (/[+-]\d{2}$/.test(iso)) iso += ':00';
    else if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(iso)) iso += 'Z';
    const instant = new Date(iso);
    return Number.isFinite(instant.getTime()) ? dateFormat.format(instant) : '—';
};
const labels: Record<string, string> = {course_starting_point: 'Find Your Starting Point', interview_answer_review: 'Interview Preparation — AI answer review', pmp_explain: 'PMP question explanations', pmp_followup: 'PMP follow-up questions', resume_analyze: 'AI Resume Assistant — analysis', resume_rewrite: 'AI Resume Assistant — rewrite', daily_challenge_review: 'Daily Challenge feedback', scenario_review: 'Scenario review', scenario_comment_review: 'Scenario comment review', ask_ai: 'Ask AI', lesson_ai_assistant: 'Course AI Assistant'};
const receiptGroups = [
    {name:'Interview Prep', matches:(code:string)=>code.startsWith('interview_')},
    {name:'Resume Builder', matches:(code:string)=>code.startsWith('resume_')},
    {name:'Daily Challenge', matches:(code:string)=>code.startsWith('daily_challenge_')},
];
export default function PlanUsage({ plan, access, creditUsage, usage, periodStart, periodEnd, credits, examAttempts, interviewSessions, interviewEnabled, refillEligible = false, history, orders }: Props) {
    const [historyOpen,setHistoryOpen] = useState(false);
    const [historyLoading,setHistoryLoading] = useState(false);
    const [historyError,setHistoryError] = useState(false);
    const loadHistory = () => {
        setHistoryOpen(true); setHistoryLoading(true); setHistoryError(false);
        router.reload({only:['history','orders'],onError:()=>setHistoryError(true),onFinish:()=>setHistoryLoading(false)});
    };
    const [showRefills,setShowRefills] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [refreshError, setRefreshError] = useState(false);
    const refreshInFlight = useRef(false);
    const lastRefresh = useRef(Date.now());
    const refresh = useCallback(() => { if (refreshInFlight.current) return; refreshInFlight.current = true; lastRefresh.current = Date.now(); setRefreshing(true); setRefreshError(false); router.reload({ only: ['creditUsage', 'credits', 'usage', 'periodStart', 'periodEnd', 'plan', 'access', 'refillEligible', 'interviewEnabled'], onError: () => setRefreshError(true), onFinish: () => { refreshInFlight.current = false; setRefreshing(false); } }); }, []);
    useEffect(() => { const restore = (event: PageTransitionEvent) => { if (event.persisted) refresh(); }; window.addEventListener('pageshow', restore); const focus = () => { if (Date.now() - lastRefresh.current >= 1000) refresh(); }; window.addEventListener('focus', focus); return () => { window.removeEventListener('pageshow', restore); window.removeEventListener('focus', focus); }; }, [refresh]);
    const status = plan.status === 'cancel_at_term_end' ? 'Cancels at term end' : plan.source === 'complimentary' ? 'Complimentary access' : 'Active';
    const totalRequests = usage.reduce((n,r)=>n+Number(r.requests),0);
    const totalTokens = usage.reduce((n,r)=>n+Number(r.tokens),0);
    const featureGroups = receiptGroups.map(group=>({name:group.name, rows:usage.filter(row=>group.matches(row.feature_code))}));
    const otherUsage = usage.filter(row=>!receiptGroups.some(group=>group.matches(row.feature_code)));
    if (otherUsage.length) featureGroups.push({name:'Other AI features',rows:otherUsage});
    return <GrowthLayout mainClassName="wrap section pm-launch pmw-prototype pm-ai-usage au-page">
        <Head title="AI Usage"/><header className="intro"><h1>AI Usage</h1><p>See what each feature used and what you have left this month.</p></header>
        <p className="notice au-notice">This is your account’s shared AI allowance. The totals below count completed requests only.</p>
        <section className="au-meter" aria-label="Current AI allowance"><div><b>{plan.name} · Shared AI credits</b><p>{fmt(creditUsage.remaining)} credits available · {fmt(creditUsage.reserved)} reserved{plan.next_cycle_at&&<> · Next cycle: {date(plan.next_cycle_at)}</>}</p></div><div className="au-links"><Link className="au-link" href={applicationUrl('/membership?view=plans')}>Membership plans</Link><button className="au-link" type="button" onClick={refresh} disabled={refreshing}>{refreshing ? 'Refreshing…' : 'Refresh usage'}</button></div></section>
        {refreshError && <p role="alert">Could not refresh AI usage. Please try again.</p>}
        <div className="grid g3 au-metrics">{[['Credits used',usage.reduce((n,r)=>n+Number(r.credits),0)],['Provider tokens',totalTokens],['Completed requests',totalRequests]].map(([label,value])=><div key={label} className="card au-card"><h3>{label}</h3><p className="au-number">{fmt(Number(value))}</p></div>)}</div>
        <section className="card au-card au-panel"><h2>Usage by feature</h2><p>Completed requests, {date(periodStart)} to {date(periodEnd)} (exclusive).</p>
            <div className="au-history">{featureGroups.map(group=>{
                const sum=group.rows.reduce((total,row)=>total+Number(row.credits),0);
                return <details className="au-receipt" key={group.name} open={group.rows.length>0}><summary>{group.name} · {fmt(sum)} {sum===1?'credit':'credits'}</summary>{group.rows.length>0?group.rows.map(row=><details className="au-receipt" key={row.feature_code}><summary>{labels[row.feature_code]??row.feature_code} · {fmt(row.credits)} {Number(row.credits)===1?'credit':'credits'}</summary><p>{fmt(row.requests)} completed requests · {fmt(row.tokens)} provider tokens in this period.</p></details>):<p>No metered actions this month.</p>}</details>;
            })}</div>
        </section>
        <p className="au-footnote"><Link className="au-link" href={applicationUrl('/dashboard?growth=overview')}>Back to My Growth</Link></p>
        <details className="au-preserved"><summary>Plan, refill options and payment history</summary><div className="pm-account-page">
        <section className="pm-account-card pm-account-hero pm-account-row"><div className="pm-account-plan-heading"><Crown className="pm-account-icon" aria-hidden="true"/><div><h2>{plan.name} <span className={`pm-account-status ${plan.status === 'cancel_at_term_end' ? 'is-pending' : 'is-success'}`}>{status}</span></h2><p>{plan.source === 'subscription' ? `Billing period · ${date(plan.starts_at)} – ${date(plan.ends_at)} (${plan.months} months)` : plan.source === 'complimentary' ? (plan.ends_at ? `Access validity · ${date(plan.starts_at)} – ${date(plan.ends_at)} (${plan.months} ${plan.months === 1 ? 'month' : 'months'})` : (plan.code === 'free' ? 'Free access · No expiry' : 'Non-billed access · Validity not recorded')) : 'Free access · No expiry'}</p>{plan.next_term ? <p>Next prepaid term · {plan.next_term.name} · {date(plan.next_term.starts_at)} – {date(plan.next_term.ends_at)}</p> : plan.source === 'subscription' && <p>Next prepaid term · Not scheduled</p>}</div></div><Link href={applicationUrl("/membership?view=plans")} className="pm-button">{plan.code === 'free' ? 'Compare plans' : 'Manage membership'}</Link></section>
        <div className="pm-account-row"><h2 className="pm-account-section">AI credits</h2><button type="button" className="pm-button pm-button--outline" onClick={refresh} disabled={refreshing}><RefreshCcw className="au-refresh-icon" aria-hidden="true"/> Refresh</button></div><p>Shared credit balance across all eligible AI features.</p>{refreshError && <p role="alert">Could not refresh AI usage. Please try again.</p>}<div className="pm-account-grid">{([{label:'Allocated',value:creditUsage.allocated,Icon:Plus},{label:'Used',value:creditUsage.used,Icon:TrendingUp},{label:'Remaining',value:creditUsage.remaining,Icon:ChartPie}]).map(({label,value,Icon}) => <div key={label} className="pm-account-card pm-account-stat-card"><Icon className="pm-account-icon" aria-hidden="true"/><h3>{label}</h3><strong className="pm-account-stat">{fmt(value)}</strong></div>)}</div>
        <div className="pm-account-row">{refillEligible && <button type="button" className="pm-button pm-button--outline" onClick={() => setShowRefills(v => !v)} aria-expanded={showRefills}>{showRefills ? "Close refills" : "Refill AI credits"}</button>}</div>{refillEligible && showRefills && <PmpAiRefillPanel eligible={refillEligible} onRefilled={refresh}/>}<section className="pm-account-card"><h3>Current credit allocation</h3><ProgressBar label="Shared credits used" max={creditUsage.allocated} value={creditUsage.used}/><p className="pm-account-meta">{fmt(creditUsage.used)} of {fmt(creditUsage.allocated)} credits used · {fmt(credits.reserved)} reserved</p><p className="pm-account-meta">Includes active grants and pending reservations. Individual grant expiry dates may differ.</p><p className="pm-account-meta">Purchased balance: {fmt(creditUsage.purchasedRemaining)} · Promotional refill balance: {fmt(creditUsage.promotionalRemaining)}</p><p className="pm-account-meta">{plan.next_cycle_at ? `Next membership cycle boundary: ${date(plan.next_cycle_at)} (subject to active allowance policy).` : 'No further cycle scheduled within the current membership term.'}</p></section>
        <section className="pm-account-card pm-account-section"><h2>AI usage by feature</h2><p className="pm-account-meta">Completed AI requests during {date(periodStart)} – {date(periodEnd)} (exclusive end date).</p>{usage.length ? <div className="pm-account-table-wrap" role="region" aria-label="AI usage by feature" tabIndex={0}><table><caption className="sr-only">AI usage by feature</caption><thead><tr><th scope="col">Feature</th><th scope="col" className="pm-account-number">Credits used</th><th scope="col" className="pm-account-number">Provider tokens</th><th scope="col" className="pm-account-number">Requests</th></tr></thead><tbody>{usage.map(row => <tr key={row.feature_code}><td>{labels[row.feature_code] ?? row.feature_code}</td><td className="pm-account-number">{fmt(row.credits)}</td><td className="pm-account-number">{fmt(row.tokens)}</td><td className="pm-account-number">{fmt(row.requests)}</td></tr>)}</tbody></table></div> : <p>No completed AI requests this month.</p>}</section>
        <section className="pm-account-card pm-account-section"><h2>Feature access &amp; activity</h2><div className="pm-account-table-wrap" role="region" aria-label="Feature access and activity" tabIndex={0}><table><caption className="sr-only">Feature access and activity</caption><thead><tr><th scope="col">Feature</th><th scope="col">Plan access</th><th scope="col">Activity</th></tr></thead><tbody><tr><td><Link className="pm-account-inline-link" href={applicationUrl(access.examSimulator ? '/exams/pmp' : '/membership?view=plans')}>Exam Simulator</Link></td><td><span className={`pm-account-status ${access.examSimulator ? 'is-success' : 'is-neutral'}`}>{access.examSimulator ? 'Available' : 'Not included in your plan'}</span></td><td>{fmt(examAttempts)} completed PMP attempts</td></tr><tr><td><Link className="pm-account-inline-link" href={applicationUrl(access.resume ? '/dashboard/resume-assistant' : '/membership?view=plans')}>AI Resume Assistant</Link></td><td><span className={`pm-account-status ${access.resume ? 'is-success' : 'is-neutral'}`}>{!access.resume ? 'Unavailable' : access.resumeAi ? 'AI suggestions available' : 'Builder & export available'}</span></td><td>{fmt(usage.filter(r=>r.feature_code.startsWith('resume_')).reduce((n,r)=>n+Number(r.requests),0))} AI requests this month</td></tr><tr><td><Link className="pm-account-inline-link" href={applicationUrl("/interview-preparation")}>Interview preparation</Link></td><td><span className={`pm-account-status ${interviewEnabled ? 'is-success' : 'is-neutral'}`}>{interviewEnabled ? "Available" : "Unavailable"}</span></td><td>{fmt(interviewSessions)} completed sessions</td></tr></tbody></table></div><p className="pm-account-meta">Plan access does not guarantee AI service availability or sufficient credits.</p></section>
        <section className="pm-account-card pm-account-section"><div className="pm-account-row"><h2>Membership &amp; payment history</h2><button type="button" className="pm-button pm-button--outline" disabled={historyLoading} onClick={()=>historyOpen ? setHistoryOpen(false) : loadHistory()} aria-expanded={historyOpen}>{historyLoading ? 'Loading…' : historyOpen ? 'Hide history' : 'View history'}</button></div>
            {historyOpen && <>{historyError && <p role="alert">Could not load history. <button type="button" className="pm-button pm-button--outline" onClick={loadHistory}>Retry</button></p>}{!historyLoading && !historyError && <><h3>Recent membership changes</h3>{history?.length ? <div className="pm-account-table-wrap"><table><thead><tr><th>Date</th><th>Source</th><th>Action</th><th>Recorded validity</th></tr></thead><tbody>{history.map(event=><tr key={event.id}><td>{date(event.created_at)}</td><td>{event.source === 'subscription' ? 'Paid' : 'Complimentary'}</td><td>{event.action}</td><td>{event.after?.starts_at || event.after?.ends_at ? `${date(event.after?.starts_at)} – ${date(event.after?.ends_at)}` : event.before?.ends_at ? `Previous expiry: ${date(event.before.ends_at)}` : "—"}</td></tr>)}</tbody></table></div> : <p>No recorded membership changes.</p>}<h3>Recent payment records</h3>{orders?.length ? <div className="pm-account-table-wrap"><table><thead><tr><th>Order / date</th><th>Product</th><th>Amount</th><th>Status</th></tr></thead><tbody>{orders.map(order=><tr key={order.id}><td>{order.uuid}<br/>{date(order.created_at)}</td><td>{order.product_type === 'membership' ? 'Membership' : 'AI credits'}</td><td>{new Intl.NumberFormat('en-BD',{style:'currency',currency:order.currency}).format(Number(order.amount_minor)/100)}</td><td>{order.status.replaceAll('_',' ')}{order.verified_at && <small> · Verified {date(order.verified_at)}</small>}{order.reversed_at && <small> · Reversed {date(order.reversed_at)}</small>}</td></tr>)}</tbody></table></div> : <p>No payment orders.</p>}<p className="pm-account-meta">Latest 20 records in each category. Complimentary grants and promotional refills are not payments.</p></>}</>}
        </section>
        </div></details>
    </GrowthLayout>;
}
