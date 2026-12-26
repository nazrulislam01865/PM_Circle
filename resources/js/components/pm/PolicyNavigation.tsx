import { Link, usePage } from '@inertiajs/react';
import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import '../../../css/pm-growth-policy-nav.css';

export const policyCentrePath = '/terms?view=policies';
export const browserDataPath = '/terms?view=browser-data';

type Document = 'centre' | 'browser-data' | 'terms' | 'privacy' | 'refunds' | 'payment-help' | 'support';
const items = [
    { id: 'terms', label: 'Terms of use', path: '/terms', description: 'Read the published terms for using PMwaypoint.' },
    { id: 'privacy', label: 'Privacy policy', path: '/privacy', description: 'Read how PMwaypoint handles personal information and privacy requests.' },
    { id: 'refunds', label: 'Refunds, cancellations & returns', path: '/refund-policy', description: 'Read the published information about refunds and cancellations.' },
    { id: 'browser-data', label: 'Cookies & local data', path: browserDataPath, description: 'See how browser storage differs from your PMwaypoint account data.' },
    { id: 'payment-help', label: 'Payments & digital access', path: '/how-to-purchase', description: 'Find the available ways to purchase and access a plan.' },
    { id: 'support', label: 'Help & complaints', path: '/help-center', description: 'Get help with access, billing or a privacy question.' },
] as const;

type PolicyFrame = {labels: Record<string,string>; navigation: typeof import('@/data/policy-centre.json')['navigation']; documentImage?: string|null; documentImageAlt?:string|null};
export function usePolicyFrame() {
    return usePage<{policyFrame?:PolicyFrame}>().props.policyFrame;
}

export function usePublishedPolicyLinks() {
    const frame = usePolicyFrame();
    const { available } = usePageVisibility();
    const { memberShell, emailVerificationRequired, auth } = usePage<{
        memberShell?: unknown; emailVerificationRequired?: boolean; auth?: {user?: {email_verified_at?: string | null} | null};
    }>().props;
    const member = Boolean(memberShell && (!emailVerificationRequired || auth?.user?.email_verified_at));
    return items.map(item => ({
        ...item, label: frame?.labels[item.id] ?? item.label, path: item.id === 'support' && member ? '/help-center/contact' : item.path,
    })).filter(item => available(item.path) && (item.id !== 'support' || available('/help-center')));
}

/** Navigation only: published policy content and supported destinations remain authoritative. */
export function PolicyNavigation({ current }: { current: Document }) {
    const entries = usePublishedPolicyLinks();
    const labels = usePolicyFrame()?.navigation;
    return <nav className="pm-policy-navigation" aria-label={labels?.title ?? 'Policy navigation'}>
        <Link href={applicationUrl(policyCentrePath)} aria-current={current === 'centre' ? 'page' : undefined}>{labels?.centreLabel ?? 'Policy centre'}</Link>
        {entries.map(item =>
            <Link href={applicationUrl(item.path)} key={item.id} aria-current={item.id === current ? 'page' : undefined}>
                {item.label}
            </Link>
        )}
    </nav>;
}
