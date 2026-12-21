import { PublicPageCover } from '@/components/pm/PublicPageCover';
import { PolicyNavigation, usePolicyFrame } from '@/components/pm/PolicyNavigation';
import { LegalBody, type LegalPageData } from '@/components/pm/LegalContent';
import { PolicyDocumentBody, PolicyDocumentLinks } from '@/components/pm/PolicyDocumentBody';
import { LaunchPage } from '@/components/billing/LaunchPanels';
import { Head } from '@inertiajs/react';

export function LegalPage({ legalPage, document }: { legalPage: LegalPageData; document: 'terms' | 'privacy' }) {
    const frame = usePolicyFrame();
    const { content, version, published_at } = legalPage;
    const date = published_at ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${published_at.slice(0, 10)}T00:00:00Z`)) : null;
    const toc = content.sections.filter(section => section.show_in_toc !== false);
    return <LaunchPage policy title={content.title} subtitle={content.description}>
        <Head title={`${content.title} | PMwaypoint`}><meta name="description" content={content.meta_description}/></Head>
        <PublicPageCover image={frame?.documentImage} alt={frame?.documentImageAlt}/>
        <p className="notice pm-launch-notice">{[date && `Published ${date}`, version && `Version ${version}`].filter(Boolean).join(' · ') || 'Draft for review'}</p>
        <PolicyNavigation current={document}/>
        <PolicyDocumentBody>
            {toc.length > 0 && <nav className="card stack pm-launch-card" aria-label={content.toc_title}>
                <h2>{content.toc_title}</h2><ul className="growth-list">{toc.map(section => <li key={section.id}><a href={`#${section.id}`}>{section.toc_label || section.title}</a></li>)}</ul>
            </nav>}
            <article className="growth-legal" aria-label={content.title} data-document={document}>
                {content.sections.map(section => <section key={section.id} id={section.id} className="card stack pm-launch-card">
                    <h2>{section.title}</h2><LegalBody body={section.body}/>
                </section>)}
            </article>
        </PolicyDocumentBody>
        <PolicyDocumentLinks/>
    </LaunchPage>;
}
