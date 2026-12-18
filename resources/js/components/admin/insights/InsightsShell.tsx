import { Link } from '@inertiajs/react';
import {
    BookOpen, CalendarDays, CheckCircle2, ClipboardCheck, FileEdit,
    Flag, History, LayoutDashboard, Monitor, Settings2, ShieldAlert, Users,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { applicationUrl } from '@/lib/application-url';

export type PrimaryTab =
    | 'dashboard' | 'create' | 'articles' | 'review' | 'runs'
    | 'calendar' | 'accuracy' | 'monitoring' | 'setup'
    | 'subscribers' | 'comment-reports';

export const primaryTabs: { key: PrimaryTab; label: string; href: string; icon: typeof LayoutDashboard }[] = [
    { key: 'dashboard', label: 'Dashboard', href: '/admin/ai/insights/dashboard', icon: LayoutDashboard },
    { key: 'create', label: 'Create insight', href: '/admin/ai/insights/create', icon: FileEdit },
    { key: 'articles', label: 'Articles', href: '/admin/insight-reports', icon: BookOpen },
    { key: 'review', label: 'Review queue', href: '/admin/ai/insights?section=reports&list=review', icon: ClipboardCheck },
    { key: 'runs', label: 'Generation runs', href: '/admin/ai/insights?section=operations&view=runs', icon: History },
    { key: 'calendar', label: 'Publishing calendar', href: '/admin/ai/insights?section=operations&view=calendar', icon: CalendarDays },
    { key: 'accuracy', label: 'Accuracy reports', href: '/admin/ai/insights?section=operations&view=accuracy', icon: Flag },
    { key: 'monitoring', label: 'Monitoring', href: '/admin/ai/insights?section=operations&view=monitoring', icon: Monitor },
    { key: 'setup', label: 'Configuration', href: '/admin/ai/insights?section=setup', icon: Settings2 },
    { key: 'subscribers', label: 'Subscribers', href: '/admin/insight-reports/subscribers', icon: Users },
    { key: 'comment-reports', label: 'Reported comments', href: '/admin/insight-reports/comment-reports', icon: ShieldAlert },
];

export const configSections = [
    'Editorial Profile',
    'Topics & Article Types',
    'Research & Evidence',
    'AI Connections & Budgets',
    'Writing & Presentation',
    'Quality & Approval',
    'Images & Media',
    'Publishing & Access',
    'Diagnostics & Monitoring',
] as const;

type Props = {
    active: PrimaryTab;
    title: string;
    subtitle?: string;
    children: ReactNode;
    overview?: ReactNode;
    stage?: number;
    onStageChange?: (index: number) => void;
    action?: ReactNode;
    context?: ReactNode;
};

export function InsightsShell({ active, title, subtitle, children, overview, stage, onStageChange, action, context }: Props) {
    return (
        <div className="pm-insights-experience">
            <div className="pm-insights-shell">
                <main className="pm-insights-main">
                    {/* Breadcrumb */}
                    <div className="pm-insights-breadcrumb" aria-label="Breadcrumb">
                        Administration <span>/</span> AI &amp; Editorial <span>/</span> Insights <span>/</span> <strong>{title}</strong>
                    </div>

                    {/* Page heading */}
                    <div className="pm-insights-heading">
                        <div>
                            <h1>{title}</h1>
                            {subtitle && <p>{subtitle}</p>}
                        </div>
                        {action && <div className="pm-insights-heading-actions">{action}</div>}
                    </div>

                    {/* Navigation follows the page context, so users see what
                        they are navigating before scanning the tab controls. */}
                    <nav className="pm-insights-tabs" aria-label="Insights newsroom" role="tablist">
                        {primaryTabs.map(({ key, label, href, icon: Icon }) => (
                            <Link key={key} href={applicationUrl(href)} role="tab" aria-selected={active === key} aria-current={active === key ? 'page' : undefined} className={`pm-insights-tab${active === key ? ' is-active' : ''}`}>
                                <Icon size={16} aria-hidden="true" /><span>{label}</span>
                            </Link>
                        ))}
                    </nav>

                    {active === 'setup' && stage !== undefined && onStageChange && (
                        <nav className="pm-insights-config-tabs" aria-label="Configuration sections" role="tablist">
                            {configSections.map((label, index) => (
                                <button key={label} type="button" role="tab" aria-selected={stage === index} aria-current={stage === index ? 'step' : undefined} className={`pm-insights-config-tab${stage === index ? ' is-active' : ''}`} onClick={() => onStageChange(index)}>
                                    <span className="pm-insights-config-tab-num">{index + 1}</span>{label}
                                </button>
                            ))}
                        </nav>
                    )}

                    {/* Overview area (stats, etc.) */}
                    {overview}

                    {/* Main content with optional context sidebar */}
                    <div className={`pm-insights-content${context ? ' has-context' : ''}`}>
                        <div className="pm-insights-primary">{children}</div>
                        {context && <aside className="pm-insights-context">{context}</aside>}
                    </div>
                </main>
            </div>
        </div>
    );
}

export function InsightsCard({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
    return (
        <section className={`pm-insights-card ${className}`}>
            {title && <h2>{title}</h2>}
            {children}
        </section>
    );
}

export function InsightsStatus({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' }) {
    return (
        <span className={`pm-insights-status-pill is-${tone}`}>
            <CheckCircle2 size={13} aria-hidden="true" />
            {children}
        </span>
    );
}

export function InsightsBadge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'warn' | 'bad' }) {
    return <span className={`pm-insights-badge is-${tone}`}>{children}</span>;
}

export function statusTone(status: string): 'good' | 'warn' | 'bad' | 'neutral' {
    if (/published|approved|passed|completed|saved|active/i.test(status)) return 'good';
    if (/failed|blocked|rejected|withdrawn/i.test(status)) return 'bad';
    if (/revision|awaiting|deferred|draft|scheduled|pending/i.test(status)) return 'warn';
    return 'neutral';
}
