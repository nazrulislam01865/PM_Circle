import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';

export type TrendReportList = 'drafts' | 'published' | 'failed';
const tabs: { key: TrendReportList; label: string; href: string }[] = [
    { key: 'drafts', label: 'Drafts', href: '/admin/ai/career-trends?section=reports&list=drafts' },
    { key: 'published', label: 'Published & saved reports', href: '/admin/trend-reports' },
    { key: 'failed', label: 'Failed', href: '/admin/ai/career-trends?section=reports&list=failed' },
];

/** Match Daily Challenge tab styling and keep the same navigation on every report list. */
export function TrendReportTabs({ current }: { current: TrendReportList }) {
    return <nav className="pm-dc-tabs pm-dc-challenge-tabs" aria-label="Report lists">
        {tabs.map(({ key, label, href }) => <Link key={key} href={applicationUrl(href)} className={current === key ? 'is-active' : ''} aria-current={current === key ? 'page' : undefined}>{label}</Link>)}
    </nav>;
}
