import { LegalBody, type LegalPageData } from '@/components/pm/LegalContent';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { Head } from '@inertiajs/react';

export function LegalPage({ legalPage, document }: { legalPage: LegalPageData; document: 'terms' | 'privacy' }) {
    const { content, version, published_at } = legalPage;
    const date = published_at ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${published_at.slice(0, 10)}T00:00:00Z`)) : null;
    const toc = content.sections.filter(section => section.show_in_toc !== false);
    return <GrowthLayout mainClassName="reader">
        <Head title={`${content.title} | PMwaypoint`}><meta name="description" content={content.meta_description}/></Head>
        <h1>{content.title}</h1>
        <div className="notice growth-dialog-body"><p>{content.description}</p><p>{version && date ? `Published ${date} · Version ${version}` : 'Draft for review · 22 November 2026'}</p></div>
        {toc.length > 0 && <nav className="card stack growth-help-contact" aria-label={content.toc_title}><h2>{content.toc_title}</h2><ul className="growth-list">{toc.map(section => <li key={section.id}><a href={`#${section.id}`}>{section.toc_label || section.title}</a></li>)}</ul></nav>}
        <article className="growth-legal stack" aria-label={content.title} data-document={document}>{content.sections.map(section => <section key={section.id} id={section.id} className="stack"><h2>{section.title}</h2><LegalBody body={section.body}/></section>)}</article>
    </GrowthLayout>;
}
