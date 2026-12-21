import { applicationUrl } from '@/lib/application-url';
import { LegacyPageHeading } from '@/components/pm/PublicPageBanner';
import { Head, Link, usePage } from '@inertiajs/react';
import { Lightbulb, Sparkles } from 'lucide-react';
import { HomePhoto } from '@/components/home/v2/HomePhoto';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import '../../../css/pm-ai-resume-public.css';
import '../../../css/pm-career-prototype.css';

import type defaults from '@/data/ai-resume-assistant.json';

type ResumeStep = { title: string; text: string; image: string | null };
type ResumeContent = Omit<typeof defaults, 'experience' | 'steps' | 'examples'> & {
    experience: Omit<typeof defaults.experience, 'image'> & { image: string | null };
    examples: Omit<typeof defaults.examples, 'rewriteIcon' | 'whyIcon'> & { rewriteIcon: string | null; whyIcon: string | null; };
    steps: Omit<typeof defaults.steps, 'steps'> & { steps: ResumeStep[] };
};

function ResumeAction({ href, label, className }: { href: string; label: string; className: string }) {
    return href.startsWith('https://') || href.startsWith('#') ? <a href={applicationUrl(href)} className={className}>{label}</a> : <Link href={applicationUrl(href)} className={className}>{label}</Link>;
}

function StudyCard({ study }: { study: ResumeContent['experience']['studies'][number] }) {
    return <div className="pm-public-resume-study"><strong className="pm-public-resume-stat">{study.value}</strong><p>{study.text}</p><a href={applicationUrl(study.href)} target="_blank" rel="noopener noreferrer">{study.label}</a></div>;
}

function StepCard({ step, number, label }: { step: ResumeStep; number: number; label: string }) {
    return <li className="pm-public-resume-split pm-public-resume-step"><div className="pm-public-resume-copy"><span className="pm-public-resume-step-number">{label} {number}</span><h3>{step.title}</h3><p>{step.text}</p></div><HomePhoto photo="review" source={step.image} alt="" className="pm-public-resume-photo"/></li>;
}

function ReviewExample({ example, labels }: { example: ResumeContent['examples']['examples'][number]; labels: ResumeContent['examples'] }) {
    return <article className="pm-public-resume-example"><h3>{example.title}</h3><div className="pm-public-resume-comparison"><div className="pm-public-resume-original"><h4>{labels.originalLabel}</h4><p>“{example.original}”</p></div><div className="pm-public-resume-rewrite"><h4>{labels.rewriteIcon ? <img src={labels.rewriteIcon} className="pm-resume-guide-uploaded-icon" alt=""/> : <Sparkles aria-hidden="true"/>}{labels.rewriteLabel}</h4><p>“{example.rewrite}”</p></div></div><p className="pm-public-resume-why">{labels.whyIcon ? <img src={labels.whyIcon} className="pm-resume-guide-uploaded-icon" alt=""/> : <Lightbulb aria-hidden="true"/>}<span><strong>{labels.whyLabel}</strong> {example.why}</span></p></article>;
}

export default function AiResumeAssistant({ content }: { content: ResumeContent }) {
    const { entry, banner, experience, steps, examples, cta } = content;
    const page = usePage<{ auth?: { user?: { is_admin?: boolean } | null }; memberShell?: { featureAccess?: { resume: boolean } } }>();
    const { auth, memberShell } = page.props;
    const isMember = Boolean(auth?.user && !auth.user.is_admin);
    // The builder is the public entry. The published CMS overview remains available at ?view=learn.
    if (new URL(page.url, 'https://relative.invalid').searchParams.get('view') !== 'learn') {
        return <GrowthLayout mainClassName="wrap pm-career-route-body pm-resume-route-body"><Head title={banner.metaTitle}><meta name="description" content={banner.description}/></Head>
            <div className="pmw-prototype pm-career-surface pm-resume-entry">
            <header className="career-hero"><span className="career-tag">{entry.tag}</span><h1>{entry.title}</h1><p>{entry.description}</p></header>
            {cta.enabled && <section className="career-panel career-entry-panel" aria-label={entry.accessLabel}><h2>{isMember ? entry.memberTitle : entry.guestTitle}</h2><p>{isMember ? entry.memberDescription : entry.guestDescription}</p>
                <div className="career-actions">{isMember ? <ResumeAction href={memberShell?.featureAccess?.resume ? cta.memberHref : cta.planHref} label={memberShell?.featureAccess?.resume ? cta.memberLabel : cta.planLabel} className="career-primary"/> : <><ResumeAction href={cta.loginHref} label={cta.loginLabel || 'Sign in'} className="career-primary"/><ResumeAction href={cta.registerHref} label={cta.registerLabel || 'Create an account'} className="career-secondary"/></>}</div>
            </section>}
                <Link href={applicationUrl('/ai-resume-assistant?view=learn')}>{banner.title}: {entry.guideLabel}</Link>
            </div>
        </GrowthLayout>;
    }
    return <PublicLayout siteLayout homePrototype guideLayout banner={{title: banner.title, description: banner.description, parents: [{label: banner.parentLabel, href: banner.parentHref}], titleId: 'pm-public-resume-title'}}>
        <Head title={banner.metaTitle}><meta name="description" content={banner.description}/></Head>
        <div className="pm-public-resume-page">
            <LegacyPageHeading><section className="pm-terms-banner" aria-labelledby="pm-public-resume-title"><div className="pm-public-resume-wrap">
                <nav className="pm-terms-breadcrumb" aria-label="Breadcrumb"><Link href={applicationUrl("/")}>Home</Link><span aria-hidden="true">/</span><a href={applicationUrl(banner.parentHref)}>{banner.parentLabel}</a><span aria-hidden="true">/</span><span aria-current="page">{banner.title}</span></nav>
                <h1 id="pm-public-resume-title">{banner.title}</h1><p>{banner.description}</p>
            </div></section></LegacyPageHeading>
            <div className="pm-public-resume-wrap pm-public-resume-main">
                {experience.enabled && <section className="pm-public-resume-split pm-public-resume-feature" aria-labelledby="pm-public-resume-experience"><div className="pm-public-resume-copy">
                    <h2 id="pm-public-resume-experience">{experience.title}</h2><p>{experience.description}</p>
                    <div className="pm-public-resume-studies">{experience.studies.map((study, index) => <StudyCard key={index} study={study}/>)}</div>
                    <p className="pm-public-resume-note">{experience.note}</p>
                </div><HomePhoto photo="leader" source={experience.image} alt="" className="pm-public-resume-photo" eager/></section>}
                {steps.enabled && steps.steps.length > 0 && <section aria-labelledby="pm-public-resume-how"><h2 id="pm-public-resume-how">{steps.title}</h2><p className="pm-public-resume-subtitle">{steps.description}</p><ol className="pm-public-resume-steps">{steps.steps.map((step, index) => <StepCard key={index} step={step} number={index + 1} label={steps.stepLabel}/>)}</ol></section>}
                {examples.enabled && examples.examples.length > 0 && <section className="pm-public-resume-review" aria-labelledby="pm-public-resume-review-title"><h2 id="pm-public-resume-review-title">{examples.title}</h2><p>{examples.description}</p>{examples.examples.map((example, index) => <ReviewExample key={index} example={example} labels={examples}/>)}<p className="pm-public-resume-note">{examples.note}</p></section>}
                {cta.enabled && <section className="pm-public-resume-cta" aria-labelledby="pm-public-resume-start"><div><h2 id="pm-public-resume-start">{cta.title}</h2><p>{cta.description}</p></div><div className="pm-public-resume-actions"><Link href={applicationUrl('/ai-resume-assistant?view=builder')} className="pm-guide-button is-outline">{entry.builderLabel}</Link>{isMember ? <><ResumeAction href={memberShell?.featureAccess?.resume ? cta.memberHref : cta.planHref} label={memberShell?.featureAccess?.resume ? cta.memberLabel : cta.planLabel} className="pm-button"/><ResumeAction href={cta.importsHref} label={cta.importsLabel} className="pm-guide-button is-outline"/></> : <><ResumeAction href={cta.registerHref} label={cta.registerLabel} className="pm-guide-button"/><ResumeAction href={cta.loginHref} label={cta.loginLabel} className="pm-guide-button is-outline"/></>}</div></section>}
            </div>
        </div>
    </PublicLayout>;
}
