import { trd } from '@/lib/i18n';
import { PublicPageCover } from '@/components/pm/PublicPageCover';
import { PolicyNavigation } from '@/components/pm/PolicyNavigation';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link } from '@inertiajs/react';
import { LaunchPage } from '@/components/billing/LaunchPanels';
import { PolicyDocumentBody, PolicyDocumentLinks } from '@/components/pm/PolicyDocumentBody';

type RefundParagraph = { text: string; linkLabel?: string | null; href?: string | null };
type RefundSection = { title: string; navigationTitle: string; paragraphs: RefundParagraph[] };
const sectionIds = ['monthly-plan-payments', 'cancel-your-plan', 'payment-and-access-issues', 'consumer-rights'] as const;
type RefundContent = { banner: { title: string; description: string; notice: string; image?:string|null; imageAlt?:string|null }; navigation: { title: string; enabled: boolean } } & Record<typeof sectionIds[number], RefundSection>;

function Paragraph({ text: english, linkLabel: englishLabel, href }: RefundParagraph) {
    // Translate the whole sentence before the link is cut out of it.
    const text = trd(english);
    const linkLabel = trd(englishLabel);
    const position = linkLabel && href ? text.indexOf(linkLabel) : -1;
    if (position < 0 || !linkLabel || !href) return <>{text}</>;
    return <>{text.slice(0, position)}{href.startsWith('/') ? <Link href={applicationUrl(href)}>{linkLabel}</Link> : <a href={applicationUrl(href)}>{linkLabel}</a>}{text.slice(position + linkLabel.length)}</>;
}

export default function PolicyNotice({ content }: { content: RefundContent }) {
    const { banner, navigation } = content;
    const sections = sectionIds.map(id => ({ id, ...content[id] }));
    return <LaunchPage policy title={banner.title} subtitle={banner.description}>
        <Head title={banner.title}><meta name="description" content={banner.description}/></Head>
        <PublicPageCover image={banner.image} alt={banner.imageAlt}/>
        <p className="notice pm-launch-notice">{banner.notice}</p>
        <PolicyNavigation current="refunds"/>
        <PolicyDocumentBody>
            {navigation.enabled && <nav className="card stack pm-launch-card" aria-label={navigation.title}>
                <h2>{navigation.title}</h2><ul className="growth-list">{sections.map(section => <li key={section.id}>
                    <a href={`#${section.id}`}>{section.navigationTitle}</a>
                </li>)}</ul>
            </nav>}
            <article className="growth-legal" aria-label={banner.title}>
                {sections.map(section => <section className="card stack pm-launch-card" key={section.id} id={section.id} aria-labelledby={`${section.id}-title`}>
                    <h2 id={`${section.id}-title`}>{section.title}</h2>
                    {section.paragraphs.map((paragraph, index) => <p key={index}><Paragraph {...paragraph}/></p>)}
                </section>)}
            </article>
        </PolicyDocumentBody>
        <PolicyDocumentLinks/>
    </LaunchPage>;
}
