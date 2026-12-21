import { PublicPageCover } from '@/components/pm/PublicPageCover';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowUpRight } from 'lucide-react';
import { Fragment, useState, type KeyboardEvent, type ReactNode } from 'react';
import { AppLink, LaunchCard, LaunchPage } from '@/components/billing/LaunchPanels';
import { PolicyNavigation } from '@/components/pm/PolicyNavigation';
import { PolicyDocumentBody, PolicyDocumentLinks } from '@/components/pm/PolicyDocumentBody';
import type { DashboardShellData } from '@/types/dashboard';
import '../../../css/pm-how-to-purchase.css';

type Guide = 'membership' | 'refill';
type Step = { title: string; description: ReactNode };
type AuthProps = {
    auth: { user: { is_admin: boolean; onboarding_step: number } | null };
    memberShell: DashboardShellData | null;
};

type PurchaseContent = typeof import('@/data/how-to-purchase.json');
const choices = ['membership', 'refill'] as const;

// Preserve the original emphasis without accepting editor-supplied markup.
function guideText(text: string) {
    return text.split('Plan & Usage').map((part, index) => <Fragment key={index}>{index > 0 && <strong>Plan &amp; Usage</strong>}{part}</Fragment>);
}

function stepsFor(section: Record<string, string>, count: number): Step[] {
    return Array.from({ length: count }, (_, i) => ({title: section[`title${i+1}`], description: i + 1 === count ? guideText(section[`description${i+1}`]) : section[`description${i+1}`]}));
}

function GuideAction({ href, children, outline = false, arrow = true }: { href: string; children: ReactNode; outline?: boolean; arrow?: boolean }) {
    // Native navigation to protected destinations retains Laravel's intended login URL.
    // Public destinations use the project's existing Inertia navigation.
    const className = `pm-guide-button${outline ? ' is-outline' : ''}`;
    const content = <>{children}{arrow && <ArrowUpRight aria-hidden="true"/>}</>;
    return href === '/pricing' || href === '/contact'
        ? <Link className={className} href={applicationUrl(href)}>{content}</Link>
        : <a className={className} href={applicationUrl(href)}>{content}</a>;
}

function PurchaseSteps({ steps }: { steps: Step[] }) {
    return <ol className="pm-purchase-steps">
        {steps.map((step, index) => <li key={index}>
            <span className="pm-purchase-step-number" aria-hidden="true">{index + 1}</span>
            <div><h4>{step.title}</h4><p>{step.description}</p></div>
        </li>)}
    </ol>;
}

export default function HowToPurchase({ content }: { content: PurchaseContent }) {
    const { auth, memberShell } = usePage<AuthProps>().props;
    const [guide, setGuide] = useState<Guide>('membership');
    const user = auth?.user;
    const isMember = Boolean(user && !user.is_admin && memberShell && user.onboarding_step >= 3);
    const refillHref = user?.is_admin ? '/pricing'
        : isMember && memberShell?.plan === 'free' ? '/membership?view=plans'
        : '/exams/pmp?tab=ai';
    const supportHref = isMember ? '/help-center/contact' : '/contact?view=support';
    const isMembership = guide === 'membership';

    function selectGuide(next: Guide) {
        setGuide(next);
        document.getElementById('purchase-guide')?.scrollIntoView({ block: 'start' });
        document.getElementById(`purchase-tab-${next}`)?.focus({ preventScroll: true });
    }

    function handleTabKey(event: KeyboardEvent<HTMLButtonElement>) {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 'membership' : event.key === 'End' ? 'refill' : isMembership ? 'refill' : 'membership';
        setGuide(next);
        document.getElementById(`purchase-tab-${next}`)?.focus();
    }

    const title = content.banner.title;
    const subtitle = content.banner.description;

    return <LaunchPage policy title={title} subtitle={subtitle}>
        <Head title={title}><meta name="description" content={subtitle}/></Head>
        <PublicPageCover image={content.banner.image} alt={content.banner.imageAlt}/>
        <p className="notice pm-launch-notice">{content.banner.notice}</p>
        <PolicyNavigation current="payment-help" />
        <PolicyDocumentBody>
            <LaunchCard title={content.purchase.title}>
                <p>{content.purchase.description}</p>
                <div className="pm-launch-actions"><GuideAction href="/pricing?view=membership">{content.purchase.compareLabel}</GuideAction><GuideAction href={refillHref} outline arrow={false}>{content.purchase.refillLabel}</GuideAction></div>
            </LaunchCard>
            <LaunchCard title={content.activation.title}>
                <p>{content.activation.description}</p>
                <AppLink href={isMember ? '/membership?view=billing' : '/login'}>{isMember ? content.activation.memberLabel : content.activation.guestLabel}</AppLink>
            </LaunchCard>
            <LaunchCard title={content.receipts.title}>
                <p>{content.receipts.description}</p>
                <GuideAction href={supportHref} outline>{content.receipts.actionLabel}</GuideAction>
            </LaunchCard>
            <section id="purchase-guide" className="card stack pm-launch-card" aria-labelledby="purchase-guide-title">
                <h2 id="purchase-guide-title">{content.guide.title}</h2>
                <div className="pm-purchase-tabs" role="tablist" aria-label={content.guide.title}>
                    {choices.map(choice => <button key={choice} id={`purchase-tab-${choice}`} type="button" role="tab" className={`pm-guide-button is-outline${guide === choice ? ' is-active' : ''}`} aria-selected={guide === choice} aria-controls={`purchase-panel-${choice}`} tabIndex={guide === choice ? 0 : -1} onKeyDown={handleTabKey} onClick={() => selectGuide(choice)}>{content.guide[choice === 'membership' ? 'membershipLabel' : 'refillLabel']}</button>)}
                </div>
                {choices.map(choice => <div key={choice} id={`purchase-panel-${choice}`} role="tabpanel" tabIndex={0} aria-labelledby={`purchase-tab-${choice}`} hidden={guide !== choice}>
                    <h3>{content[choice].title}</h3>
                    <PurchaseSteps steps={stepsFor(content[choice], choice === 'membership' ? 5 : 4)}/>
                </div>)}
            </section>
            <LaunchCard title={content.faq.title}>
                {([1, 2, 3, 4] as const).map(i => <details className="pm-launch-faq" key={i} name="purchase-faq"><summary>{content.faq[`question${i}`]}</summary><p>{i === 3 ? guideText(content.faq.answer3) : content.faq[`answer${i}`]}</p></details>)}
            </LaunchCard>
        </PolicyDocumentBody>
        <PolicyDocumentLinks />
    </LaunchPage>;
}
