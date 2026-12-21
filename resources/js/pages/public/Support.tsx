import { PublicPageCover } from '@/components/pm/PublicPageCover';
import { applicationUrl } from '@/lib/application-url';
import { LegacyPageHeading } from '@/components/pm/PublicPageBanner';
import { Head, Link, usePage } from '@inertiajs/react';
import { ContactForm } from '@/components/contact/ContactForm';
import { ContactChat, ContactSupportCards } from '@/components/contact/ContactChat';
import { LaunchPage, SupportQuestions } from '@/components/billing/LaunchPanels';
import { PublicLayout } from '@/layouts/pm/PublicLayout';

type SupportProps = {
    mode: 'help' | 'contact';
    content: typeof import('@/data/public-support.json');
    topics?: string[];
    supportEmail?: string | null;
    contactAvailable?: boolean;
    recaptchaSiteKey?: string | null;
    contactStatus?: string | null;
    chatHours?: string;
};

export default function Support({ content, mode, topics = [], supportEmail = null, contactAvailable = false, recaptchaSiteKey = null, contactStatus = null, chatHours = 'Mon–Sat · 10 AM–6 PM (Bangladesh time)' }: SupportProps) {
    const page = usePage<{ errors?: Record<string,string> }>();
    const { errors } = page.props;
    const showComplaint = new URL(page.url, 'https://pmwaypoint.local').searchParams.get('view') === 'support';
    if (mode === 'contact' && showComplaint) return <LaunchPage policy title={content.complaints.title} subtitle={content.complaints.description}>
        <PublicPageCover image={content.complaints.image} alt={content.complaints.imageAlt}/>
        <p className="notice pm-launch-notice">{content.complaints.notice}</p>
        {contactStatus && <p className="notice" role="status">{contactStatus}</p>}
        <div className="pm-launch-columns"><SupportQuestions guest copy={content.questions}/><div className="pm-launch-intake"><ContactForm topics={topics} available={contactAvailable} recaptchaSiteKey={recaptchaSiteKey} copy={content.form} title={content.complaints.formTitle}/></div></div>
        <nav className="pm-launch-links" aria-label="Support links"><Link className="link" href={applicationUrl('/help-center')}>{content.complaints.helpLabel}</Link><Link className="link" href={applicationUrl('/terms?view=policies')}>{content.complaints.policyLabel}</Link></nav>
    </LaunchPage>;
    if (mode === 'help') return <PublicLayout siteLayout banner={{title: 'Help Centre', description: 'Find information about learning, practice and the PMwaypoint community.'}}>
        <Head title="Help Centre | PMwaypoint"/><div className="pm-container pm-page pm-contact-help-page"><LegacyPageHeading><h1>Help Centre</h1>
            <p>Find information about learning, practice and the PMwaypoint community.</p></LegacyPageHeading>
            <div className="pm-contact-card pm-contact-help-links"><Link href={applicationUrl("/exam-simulator/pmp#simulator-faq")}>PMP Exam Simulator FAQs</Link><Link href={applicationUrl("/learning")}>Learn &amp; Practice</Link><Link href={applicationUrl("/community")}>Community discussions</Link><Link href={applicationUrl("/contact")}>Contact us</Link></div>
        </div>
    </PublicLayout>;

    return <PublicLayout siteLayout active="/contact" banner={content.banner}>
        <Head title={`${content.banner.title} | PMwaypoint`}/><div className="pm-contact-page">
            <div className="pm-container pm-page pm-contact-container">
                <PublicPageCover image={content.banner.image} alt={content.banner.imageAlt}/>
                <LegacyPageHeading><nav className="pm-contact-crumbs" aria-label="Breadcrumb"><Link href={applicationUrl("/")}>Home</Link><span>/</span><span aria-current="page">{content.banner.title}</span></nav>
                <header className="pm-contact-page-heading"><h1>{content.banner.title}</h1><p>{content.banner.description}</p></header></LegacyPageHeading>
                {contactStatus && <div role="status" className="pm-contact-status-notice">{contactStatus}</div>}
                {errors && Object.keys(errors).length > 0 && <div role="alert" className="pm-contact-error pm-contact-status-notice">{Object.values(errors)[0]}</div>}
                <div className="pm-contact-layout"><ContactForm topics={topics} available={contactAvailable} recaptchaSiteKey={recaptchaSiteKey} copy={content.form} title={content.form.title}/><ContactSupportCards email={supportEmail} hours={chatHours} copy={content.contactCards}/></div>
            </div><ContactChat hours={chatHours} copy={content.chat}/>
        </div>
    </PublicLayout>;
}
