import { Link, router, usePoll } from '@inertiajs/react';
import { PenLine } from 'lucide-react';
import {
    createContext,
    useContext,
    useEffect,
    useRef,
    useState,
    type MouseEvent,
    type ReactNode,
} from 'react';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { api, dateTime, errorText } from './api';
import { SimulationDialog } from './SimulationDialog';
import type { StudioProps } from './types';
import { WorkflowCard } from './WorkflowCard';
import { useDraftRun } from './useDraftRun';

const tabs = [
    { key: 'review', label: 'Review Queue', href: '/admin/newsletter/review' },
    {
        key: 'preview',
        label: 'Newsroom',
        href: '/admin/newsletter/preview',
    },
    {
        key: 'logs',
        label: 'History & sources',
        href: '/admin/newsletter/logs',
    },
    { key: 'setup', label: 'Settings', href: '/admin/newsletter' },
    { key: 'ai', label: 'AI Setup', href: '/admin/newsletter/ai-setup' },
] as const;

type Actions = {
    simulate: () => void;
    automation: () => void;
    simulating: boolean;
    /** Tokens used so far by the draft being generated, or null when none is. */
    draftTokens: number | null;
};
const StudioActions = createContext<Actions>({
    simulate: () => {},
    automation: () => {},
    simulating: false,
    draftTokens: null,
});
export const useStudioActions = () => useContext(StudioActions);

/** Newsletter workspace frame inside the unchanged admin header and sidebar. `flush` saves pending edits before an action reads them. */
export function NewsletterStudio({
    tab,
    title,
    subtitle,
    status,
    studio,
    flush,
    viewing,
    children,
}: {
    tab: (typeof tabs)[number]['key'];
    title: string;
    /** Without a subtitle the heading is only for screen readers. */
    subtitle?: string;
    status?: ReactNode;
    studio: StudioProps;
    flush?: () => Promise<boolean>;
    /** The article open in the Review Queue. */
    viewing?: number;
    children: ReactNode;
}) {
    const { can } = useAdminAccess();
    const [dialog, setDialog] = useState<'simulate' | 'automation' | null>(
        null,
    );
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const { automation, estimate, settings } = studio;
    const draft = useDraftRun();
    // Scheduled runs finish in the background, so the figures on screen are refreshed while the page is open.
    usePoll(60_000, {
        only: ['estimate', 'automation', 'pendingReviews', 'readiness', 'overview'],
    });
    const writing = draft.working || studio.overview.writing;
    // While an article is being written the page follows it closely, so the next step appears on its own.
    useEffect(() => {
        if (!studio.overview.writing) return;
        const timer = setInterval(
            () =>
                router.reload({
                    only: ['overview', 'pendingReviews', 'estimate', 'issues'],
                }),
            5000,
        );
        return () => clearInterval(timer);
    }, [studio.overview.writing]);
    const opener = useRef<Element | null>(null);
    const openAutomation = () => {
        opener.current = document.activeElement;
        setError('');
        setDialog('automation');
    };

    async function simulate() {
        if (busy) return;
        setBusy(true);
        // The scenarios use the saved settings, so pending edits are stored first.
        const saved = flush ? await flush() : true;
        setBusy(false);
        setError(
            saved
                ? ''
                : 'Your latest settings are not saved, so the last saved ones are used.',
        );
        setDialog('simulate');
    }
    async function automate(active: boolean) {
        setBusy(true);
        setError('');
        try {
            if (flush && !(await flush()))
                throw new Error(
                    'Save your changes before starting automation.',
                );
            await api('/automation', 'POST', { active });
            setDialog(null);
            router.reload({ only: ['automation'] });
        } catch (failure) {
            setError(errorText(failure));
        }
        setBusy(false);
    }
    async function changeTab(event: MouseEvent<Element>, href: string) {
        if (!flush || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
            if (await flush()) router.visit(applicationUrl(href), { preserveScroll: true });
        } finally {
            setBusy(false);
        }
    }

    return (
        <AdminLayout
            title={title}
            subtitle={subtitle}
            active="/admin/newsletter"
            breadcrumb={['PMwaypoint', 'Newsletter', title]}
        >
            <div className="pm-newsletter-studio">
                <div className="nl-body">
                    <div className="nl-navigation">
                        <nav
                            className="pm-workspace-tabs"
                            aria-label="Newsletter sections"
                        >
                            {tabs.map((item) => (
                                <Link
                                    key={item.key}
                                    className="pm-workspace-tab"
                                    href={applicationUrl(item.href)}
                                    preserveScroll
                                    onClick={(event) => void changeTab(event, item.href)}
                                    aria-current={
                                        item.key === tab ? 'page' : undefined
                                    }
                                >
                                    {item.label}
                                    {item.key === 'review' &&
                                        studio.pendingReviews > 0 && (
                                            <span
                                                className="nl-tab-badge"
                                                aria-label={`${studio.pendingReviews} waiting`}
                                            >
                                                {studio.pendingReviews}
                                            </span>
                                        )}
                                </Link>
                            ))}
                        </nav>
                        <div className="nl-header-actions">
                            <button
                                type="button"
                                className={`nl-health${automation.active ? '' : ' is-off'}`}
                                title="Open automatic publishing"
                                onClick={openAutomation}
                            >
                                <i aria-hidden="true" />
                                Automatic publishing:{' '}
                                {automation.active ? 'On' : 'Off'}
                            </button>
                            {can('newsletter.manage') && (
                                <button
                                    type="button"
                                    className="nl-button is-blue"
                                    // Not `disabled`: focus must still be here when the dialog closes.
                                    aria-disabled={busy}
                                    onClick={simulate}
                                >
                                    <PenLine size={16} aria-hidden="true" />
                                    {can('newsletter.create')
                                        ? 'Write an article'
                                        : 'Simulate pipeline run'}
                                </button>
                            )}
                        </div>
                    </div>
                    {tab !== 'preview' && tab !== 'ai' && (
                        <WorkflowCard
                            studio={studio}
                            writing={writing}
                            following={draft.working}
                            viewing={viewing}
                            onWrite={simulate}
                        />
                    )}
                    {status}
                    <StudioActions.Provider
                        value={{
                            simulate,
                            automation: openAutomation,
                            simulating: busy,
                            draftTokens: draft.working
                                ? (draft.run?.tokens ?? 0)
                                : null,
                        }}
                    >
                        {children}
                    </StudioActions.Provider>
                </div>
                <Dialog
                    open={dialog === 'automation'}
                    onOpenChange={(open) => {
                        if (!open) setDialog(null);
                    }}
                >
                    <DialogContent
                        className="nl-dialog"
                        onCloseAutoFocus={() => {
                            if (opener.current instanceof HTMLElement)
                                opener.current.focus();
                        }}
                    >
                        <>
                            <DialogTitle>
                                {automation.active
                                    ? 'Automatic publishing is on'
                                    : 'Automatic publishing is off'}
                            </DialogTitle>
                            <DialogDescription>
                                {automation.active
                                    ? 'AI writes an article for each time in your schedule and publishes it if it passes every check. The others wait for your review. No email is sent.'
                                    : 'When it is on, AI writes an article for each time in your schedule, uses paid AI, and publishes it if it passes every check. No email is sent.'}
                            </DialogDescription>
                            <dl className="nl-facts">
                                <div>
                                    <dt>Next article</dt>
                                    <dd>
                                        {automation.next
                                            ? `${dateTime(automation.next, settings.timezone)} (${settings.timezone})`
                                            : settings.mode === 'auto'
                                              ? 'None planned'
                                              : 'Manual mode has no schedule'}
                                    </dd>
                                </div>
                                <div>
                                    <dt>Recent runs</dt>
                                    <dd>
                                        {estimate.runs
                                            ? `${estimate.runs - estimate.failed} of ${estimate.runs} finished (${estimate.uptime}%)`
                                            : 'None yet'}
                                    </dd>
                                </div>
                                <div>
                                    <dt>Backup cover if an image fails</dt>
                                    <dd>
                                        {settings.cover_fallback ? 'On' : 'Off'}
                                    </dd>
                                </div>
                                <div>
                                    <dt>Spent this month</dt>
                                    <dd>
                                        ${estimate.spent.toFixed(2)} of $
                                        {settings.monthly_cap}
                                    </dd>
                                </div>
                            </dl>
                            {!automation.active && automation.pausedReason && (
                                <p className="nl-note">
                                    {automation.pausedReason}
                                </p>
                            )}
                            {!automation.active && automation.problem && (
                                <p className="nl-note is-warning">
                                    {automation.problem}
                                </p>
                            )}
                            {can('newsletter.publish') ? (
                                <button
                                    type="button"
                                    className={`nl-button ${automation.active ? 'is-navy' : 'is-blue'}`}
                                    disabled={
                                        busy ||
                                        (!automation.active &&
                                            (!!automation.problem ||
                                                settings.mode !== 'auto'))
                                    }
                                    onClick={() => automate(!automation.active)}
                                >
                                    {automation.active
                                        ? 'Pause automation'
                                        : 'Start automation'}
                                </button>
                            ) : (
                                <p className="nl-note">
                                    You need publish access to change this.
                                </p>
                            )}
                        </>
                        {error && (
                            <p className="nl-error" role="alert">
                                {error}
                            </p>
                        )}
                    </DialogContent>
                </Dialog>
                {dialog === 'simulate' && (
                    <SimulationDialog
                        warning={error}
                        draft={draft}
                        estimate={estimate}
                        settings={settings}
                        onClose={() => setDialog(null)}
                    />
                )}
            </div>
        </AdminLayout>
    );
}
