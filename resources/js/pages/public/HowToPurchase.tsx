import { applicationUrl } from '@/lib/application-url';
import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowRight, ArrowUpRight, BookOpen, Sparkles } from 'lucide-react';
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { LegacyPageHeading, PublicPageBanner, type PublicPageBannerData } from '@/components/pm/PublicPageBanner';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import type { DashboardShellData } from '@/types/dashboard';
import '../../../css/pm-how-to-purchase.css';

type Guide = 'membership' | 'refill';
type Step = { title: string; description: ReactNode };
type AuthProps = {
    auth: { user: { is_admin: boolean; onboarding_step: number } | null };
    memberShell: DashboardShellData | null;
};

const choices = [
    { id: 'membership', label: 'Membership', description: 'Buy or upgrade a plan' },
    { id: 'refill', label: 'AI Refill', description: 'Add AI balance on Plus or Pro' },
] as const;

const membershipSteps: Step[] = [
    { title: 'Sign in or create an account', description: 'Use the PMwaypoint account you want the membership on.' },
    { title: 'Compare Free, Plus, and Pro', description: 'Check which plan includes the features you need, such as the PMP® Exam Simulator, courses, or AI Interview Preparation.' },
    { title: 'Choose your plan and billing period', description: 'Review the price, billing period, and included benefits before continuing.' },
    { title: 'Complete your payment', description: 'At checkout, review the total and choose an available payment method.' },
    { title: 'Check your membership', description: <>Once payment is confirmed, open <strong>Plan &amp; Usage</strong> to see your active plan and available AI balance.</> },
];

const refillSteps: Step[] = [
    { title: 'Open Plan & Usage', description: 'Sign in to your Plus or Pro account. If you’re on Free, upgrade to Plus or Pro first.' },
    { title: 'Select Refill AI Balance', description: 'Open the refill options in the PMP Exam Simulator’s AI Usage tab.' },
    { title: 'Choose a refill', description: 'Review how much AI balance it adds and what it costs.' },
    { title: 'Complete payment', description: <>Once confirmed, check your updated balance in <strong>Plan &amp; Usage</strong>.</> },
];

const faqs = [
    { question: 'Do I need a paid plan to buy an AI refill?', answer: 'Yes. You need an active paid Plus or Pro membership to buy an AI refill. If you’re on Free, upgrade first.' },
    { question: 'Does an AI refill give me access to features on a higher plan?', answer: 'No. An AI refill adds credits for eligible AI features; it does not change your membership, unlock higher-plan features, or increase the monthly PMP token allowance.' },
    { question: 'Where can I see my current plan and remaining AI balance?', answer: <>Sign in and open <strong>Plan &amp; Usage</strong> to check your membership, remaining PMP tokens and available AI credits.</> },
    { question: 'What should I do if I paid but my plan or AI balance hasn’t updated?', answer: 'Allow the payment to be verified, then check Plan & Usage again. If it is still missing, contact support with your transaction reference. Do not repeat a pending payment. Purchase options are only available when the relevant checkout is enabled.' },
];

function GuideIcon({ guide }: { guide: Guide }) {
    const Icon = guide === 'membership' ? BookOpen : Sparkles;
    return <span className="pm-purchase-icon" aria-hidden="true"><Icon size={18} /></span>;
}

function GuideAction({ href, children, outline = false, arrow = true }: { href: string; children: ReactNode; outline?: boolean; arrow?: boolean }) {
    // Native navigation to protected destinations retains Laravel's intended login URL.
    // Public destinations use the project's existing Inertia navigation.
    const className = `pm-guide-button${outline ? ' is-outline' : ''}`;
    const content = <>{children}{arrow && <ArrowUpRight size={16} aria-hidden="true"/>}</>;
    return href === '/pricing' || href === '/contact'
        ? <Link className={className} href={applicationUrl(href)}>{content}</Link>
        : <a className={className} href={applicationUrl(href)}>{content}</a>;
}

function PurchaseSteps({ steps }: { steps: Step[] }) {
    return <ol className="pm-purchase-steps">
        {steps.map((step, index) => <li key={step.title}>
            <span className="pm-purchase-step-number" aria-hidden="true">{index + 1}</span>
            <div><h4>{step.title}</h4><p>{step.description}</p></div>
        </li>)}
    </ol>;
}

export default function HowToPurchase() {
    const { auth, memberShell } = usePage<AuthProps>().props;
    const [guide, setGuide] = useState<Guide>('membership');
    const user = auth?.user;
    const isMember = Boolean(user && !user.is_admin && memberShell && user.onboarding_step >= 3);
    const refillHref = user?.is_admin ? '/pricing'
        : isMember && memberShell?.plan === 'free' ? '/membership?view=plans'
        : '/exams/pmp?tab=ai';
    const supportHref = isMember ? '/help-center/contact' : '/contact';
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

    const banner: PublicPageBannerData = {
        title: 'How to Purchase',
        titleId: 'purchase-title',
        description: 'Choose a PMwaypoint plan for the courses, exam practice, and AI tools you want to use. AI refills are available with Plus and Pro memberships.',
        eyebrow: 'PMwaypoint Membership',
        // The member shell already renders the shared breadcrumb above the banner.
        showBreadcrumb: !isMember,
        actions: <><GuideAction href="/pricing">Compare Plans</GuideAction><GuideAction href={refillHref} outline arrow={false}>Refill AI Balance</GuideAction></>,
        aside: <div className="pm-panel pm-purchase-choice-list" role="group" aria-label="Choose a purchase guide">
            {choices.map(choice => <button type="button" key={choice.id} className="pm-purchase-choice" onClick={() => selectGuide(choice.id)} aria-controls={`purchase-panel-${choice.id}`} aria-pressed={guide === choice.id}>
                <GuideIcon guide={choice.id}/><span><strong>{choice.label}</strong><small>{choice.description}</small></span><ArrowRight className="pm-purchase-choice-arrow" size={17} aria-hidden="true"/>
            </button>)}
        </div>,
    };

    return <PublicLayout active="/how-to-purchase" siteLayout guideLayout memberBanner banner={banner}>
        <Head title="How to Purchase"><meta name="description" content={banner.description}/></Head>
        <LegacyPageHeading><PublicPageBanner {...banner}/></LegacyPageHeading>
        <div className="pm-purchase-page">
            <section id="purchase-guide" className="pm-purchase-section" aria-labelledby="purchase-guide-title">
                <div className="pm-container pm-purchase-wrap">
                    <h2 id="purchase-guide-title">Purchase Guide</h2>
                    <div className="pm-purchase-tabs" role="tablist" aria-label="Purchase Guide">
                        {choices.map(choice => <button key={choice.id} id={`purchase-tab-${choice.id}`} type="button" role="tab" className={`pm-guide-button is-outline${guide === choice.id ? ' is-active' : ''}`} aria-selected={guide === choice.id} aria-controls={`purchase-panel-${choice.id}`} tabIndex={guide === choice.id ? 0 : -1} onKeyDown={handleTabKey} onClick={() => setGuide(choice.id)}>{choice.label}</button>)}
                    </div>
                    {choices.map(choice => <div key={choice.id} id={`purchase-panel-${choice.id}`} role="tabpanel" tabIndex={0} aria-labelledby={`purchase-tab-${choice.id}`} hidden={guide !== choice.id} className="pm-panel pm-purchase-card pm-purchase-guide-grid">
                        <div>
                            <h3>{choice.id === 'membership' ? 'Buy or upgrade a membership' : 'Buy an AI refill'}</h3>
                            {choice.id === 'refill' && <p className="pm-purchase-guide-description">Need more AI balance for résumé suggestions, interview feedback, or exam review? Plus and Pro members can buy a refill without changing plans.</p>}
                            <PurchaseSteps steps={choice.id === 'membership' ? membershipSteps : refillSteps}/>
                        </div>
                        <aside className="pm-panel pm-purchase-aside">
                            <GuideIcon guide={choice.id}/>
                            <h3>{choice.id === 'membership' ? 'Which plan fits?' : 'Available on Plus and Pro'}</h3>
                            <p>{choice.id === 'membership' ? 'Compare access to the features you use before choosing a plan.' : 'On Free? Upgrade to Plus or Pro to buy an AI refill.'}</p>
                            <GuideAction href={choice.id === 'membership' ? '/pricing' : refillHref}>{choice.id === 'membership' ? 'Compare Plans' : 'Refill AI Balance'}</GuideAction>
                        </aside>
                    </div>)}
                </div>
            </section>
            <section id="purchase-faqs" className="pm-purchase-section pm-purchase-faq-section" aria-labelledby="purchase-faq-title">
                <div className="pm-container pm-purchase-wrap pm-purchase-faq-grid">
                    <div><h2 id="purchase-faq-title">Frequently asked questions</h2><p>Find answers about plan access, AI refills, and payment status.</p></div>
                    <div className="pm-purchase-faq-list">
                        {faqs.map((faq, index) => <details className="pm-panel" key={faq.question} name="purchase-faq" open={index === 0 ? true : undefined}><summary>{faq.question}</summary><p>{faq.answer}</p></details>)}
                    </div>
                </div>
            </section>
            <section className="pm-purchase-section" aria-labelledby="purchase-help-title">
                <div className="pm-container pm-purchase-wrap pm-panel pm-purchase-support pm-purchase-card">
                    <div><h2 id="purchase-help-title">Need help with a purchase?</h2><p>Have your transaction reference ready if you’ve already paid.</p></div>
                    <GuideAction href={supportHref} outline>Contact Support</GuideAction>
                </div>
            </section>
        </div>
    </PublicLayout>;
}
