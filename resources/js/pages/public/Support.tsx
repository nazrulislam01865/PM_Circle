import { Link, usePage } from '@inertiajs/react';
import { PublicPageCover } from '@/components/pm/PublicPageCover';
import { applicationUrl } from '@/lib/application-url';
import { ContactForm } from '@/components/contact/ContactForm';
import { LaunchCard, LaunchPage, SupportQuestions } from '@/components/billing/LaunchPanels';
import { PolicyNavigation } from '@/components/pm/PolicyNavigation';

type SupportProps = {
    content: typeof import('@/data/public-support.json');
    topics: string[];
    supportEmail: string | null;
    contactAvailable: boolean;
    recaptchaSiteKey: string | null;
    contactStatus?: string | null;
};

export default function Support({ content, topics, supportEmail, contactAvailable, recaptchaSiteKey, contactStatus }: SupportProps) {
    const { errors } = usePage<{ errors?: Record<string,string> }>().props;
    return <LaunchPage policy title={content.helpCentre.title} subtitle={content.complaints.description}>
        <PolicyNavigation current="support"/>
        <PublicPageCover image={content.complaints.image} alt={content.complaints.imageAlt}/>
        <p className="notice pm-launch-notice">{content.complaints.notice}</p>
        {contactStatus && <p role="status" className="notice">{contactStatus}</p>}
        {errors && Object.keys(errors).length > 0 && <p role="alert" className="notice">{Object.values(errors)[0]}</p>}
        <div className="pm-launch-columns"><SupportQuestions guest copy={content.questions}/>
            <LaunchCard title={content.complaints.formTitle}><ContactForm topics={topics} available={contactAvailable}
                recaptchaSiteKey={recaptchaSiteKey} supportEmail={supportEmail} copy={content.form}/></LaunchCard>
        </div>
        <nav className="pm-launch-actions" aria-label="Support links"><Link className="link" href={applicationUrl('/help-center?view=guides')}>{content.complaints.helpLabel}</Link>
            <Link className="link" href={applicationUrl('/terms?view=policies')}>{content.complaints.policyLabel}</Link></nav>
    </LaunchPage>;
}
