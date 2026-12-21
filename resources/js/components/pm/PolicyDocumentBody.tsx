import { AppLink } from '@/components/billing/LaunchPanels';
import { usePolicyFrame, usePublishedPolicyLinks } from '@/components/pm/PolicyNavigation';
import type { ReactNode } from 'react';
import '../../../css/pm-policy-documents.css';

export function PolicyDocumentBody({children}: {children: ReactNode}) {
    return <div className="pm-launch-policy pm-terms-article">{children}</div>;
}

export function PolicyDocumentLinks() {
    const items = usePublishedPolicyLinks();
    const labels = usePolicyFrame()?.navigation;
    const help = items.find(item => item.id === 'support');
    const payment = items.find(item => item.id === 'payment-help');
    return <nav className="pm-launch-links" aria-label="Policy help">
        {help && <AppLink href={help.path}>{labels?.helpLabel ?? 'Get help'}</AppLink>}
        {payment && <AppLink href={payment.path}>{labels?.paymentLabel ?? 'Payments & digital access'}</AppLink>}
    </nav>;
}
