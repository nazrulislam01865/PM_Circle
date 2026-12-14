import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';

export type TrendReportList = 'drafts' | 'published' | 'failed';
const tabs: { key: TrendReportList; label: string; href: string }[] = [
    { key: 'published', label: 'Reports', href: '/admin/insight-reports' },
    { key: 'drafts', label: 'Review & publishing', href: '/admin/ai/insights?section=reports&list=review' },
    { key: 'failed', label: 'Failed', href: '/admin/ai/insights?section=reports&list=failed' },
];

/** Match Daily Challenge tab styling and keep the same navigation on every report list. */
export function TrendReportTabs({ current, onNavigate }: { current: TrendReportList; onNavigate?:()=>boolean }) {
    return <nav className="pm-dc-tabs pm-dc-challenge-tabs" aria-label="Report lists">
        {tabs.map(({ key, label, href }) => <Link key={key} href={applicationUrl(href)} className={current === key ? 'is-active' : ''} aria-current={current === key ? 'page' : undefined} onClick={event=>{if(onNavigate&&!onNavigate())event.preventDefault();}}>{label}</Link>)}
    </nav>;
}
