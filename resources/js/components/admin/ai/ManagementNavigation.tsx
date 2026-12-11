import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { ArrowRight, type LucideIcon } from 'lucide-react';
import { ActionLink, Notice, Panel } from './WorkspaceShared';

type Destination = { title: string; href: string; description: string; icon: LucideIcon };

export function AiDestinationCards({ links }: { links: readonly Destination[] }) {
    return <div className="pm-ai-management-grid">{links.map(({ icon: Icon, ...link }) => <Link className="pm-admin-panel pm-ai-management-card" key={link.href} href={applicationUrl(link.href)}>
        <span className="pm-ai-workspace-icon"><Icon size={19} aria-hidden="true"/></span>
        <span className="pm-ai-management-card-text"><strong>{link.title}</strong><span>{link.description}</span></span>
        <ArrowRight size={17} aria-hidden="true" className="pm-ai-management-arrow"/>
    </Link>)}</div>;
}

export function AiSetupGuide({ gatewayEnabled }: { gatewayEnabled?: boolean }) {
    const steps = [
        { title: 'Set usage and spending limits', description: 'Review model prices, spending limits and member allowances before paid tests.', href: '/admin/ai/workspace/limits', action: 'Set limits' },
        { title: 'Connect your AI provider', description: 'Add your key, choose the features to connect and select Test & connect.', href: '/admin/ai/workspace/keys', action: 'Connect AI' },
        { title: 'Configure your AI features', description: 'Review feature-specific settings, enable the features you need and run their available tests.', href: '/admin/ai/workspace/assistants', action: 'Choose features' },
    ];
    return <Panel title="Set up AI in three steps" description="Use these steps for a new setup or open any step to update an existing one.">
        {gatewayEnabled === false && <Notice>The AI gateway is disabled in the server configuration. You can prepare settings here, but live AI requests require the server gateway to be enabled.</Notice>}
        <ol className="pm-ai-management-steps">{steps.map((step, index) => <li key={step.href}><span className="pm-ai-management-number">{index + 1}</span><div><strong>{step.title}</strong><p>{step.description}</p></div><ActionLink href={step.href}>{step.action} <ArrowRight size={15} aria-hidden="true"/></ActionLink></li>)}</ol>
        <p className="pm-admin-hint">Guided setup connects only the selected features. Feature enablement remains under AI features. For errors, open <Link href={applicationUrl("/admin/ai/workspace/health")}>Connection health</Link> or <Link href={applicationUrl("/admin/ai/workspace/advanced")}>Advanced</Link>.</p>
    </Panel>;
}

