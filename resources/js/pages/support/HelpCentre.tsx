import { EditorialIcon } from '@/components/pm/EditorialIcon';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { applicationUrl } from '@/lib/application-url';
import { requestKey } from '@/lib/request-key';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, BookOpen, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { searchHelpGuides, visibleHelpGuides, type GuideCopy } from '@/components/account/helpGuides';

export default function HelpCentre({ publicView = false, copy, guideCopy }: { guideCopy: GuideCopy; publicView?: boolean; copy: Pick<typeof import('@/data/public-support.json'), 'helpCentre' | 'guideReader' | 'helpContact'> }) {
    const { props: { profileResumeImportsVisible }, url } = usePage<{ profileResumeImportsVisible?: boolean }>();
    const route = new URL(url, 'https://pmwaypoint.local');
    const guide = route.searchParams.get('guide');
    const guideParts = guide?.split('/') ?? [];
    const [selectedTopic, selectedArticle] = guideParts.length === 2 ? guideParts : [];
    const helpPath = applicationUrl(publicView ? '/help-center' : '/help-center/guides');
    const guideHref = (topic: string, article: string) => helpPath + '?' + new URLSearchParams({guide: topic + '/' + article}).toString();
    const [query, setQuery] = useState('');
    const heading = useRef<HTMLHeadingElement>(null);
    const olderGuide = useRef(guide);
    useEffect(() => {
        if (olderGuide.current !== guide) {
            heading.current?.focus({ preventScroll: true });
            olderGuide.current = guide;
        }
    }, [guide]);
    const [submissionKey] = useState(() => requestKey());
    const form = useForm({ topic: 'Account & profile', subject: 'Help Center request', details: '', submission_key: submissionKey });
    const topic = visibleHelpGuides(profileResumeImportsVisible, guideCopy).find(g => g.id === selectedTopic);
    const article = topic?.articles.find(a => a.id === selectedArticle);
    const matches = searchHelpGuides(query, profileResumeImportsVisible, guideCopy);
    const count = matches.reduce((total, g) => total + g.articles.length, 0);
    return <GrowthLayout mainClassName="wrap section">
        <Head title={article?.title ?? copy.helpCentre.title}/>
        <div className="intro"><h1 ref={heading} tabIndex={-1}>{article?.title ?? copy.helpCentre.title}</h1><p>{article ? topic?.name : copy.helpCentre.description}</p></div>
        {article && topic ? <div className="stack">
            <div><Link className="btn outline" href={publicView ? helpPath+'?view=guides' : helpPath} preserveState><ArrowLeft className="ico" /> {copy.guideReader.backLabel}</Link></div>
            <article className="card stack"><h2>{copy.guideReader.quickAnswer}</h2><p>{article.quickAnswer}</p><h2>{copy.guideReader.steps}</h2><ol className="growth-list">{article.steps.map((step, i) => <li key={i}>{step}</li>)}</ol></article>
            {topic.articles.length > 1 && <section className="card stack"><h3>{copy.guideReader.related}</h3>{topic.articles.filter(a => a.id !== article.id).map(a => <Link key={a.id} className="btn outline" href={guideHref(topic.id, a.id)} preserveState>{a.title}</Link>)}</section>}
        </div> : <>
            <div className="row growth-search-form"><EditorialIcon src={copy.helpCentre.searchIcon} size={20} className="ico"><Search className="ico" /></EditorialIcon><input type="search" aria-label={copy.helpCentre.searchLabel} placeholder={copy.helpCentre.searchLabel} value={query} onChange={e => setQuery(e.target.value)} /></div>
            {guide && <p className="notice" role="status">{copy.helpCentre.notAvailable}</p>}
            {query.trim() && <p role="status" aria-live="polite">{count} {count === 1 ? copy.helpCentre.singleResult : copy.helpCentre.pluralResult}</p>}
            <div className="grid g2">{matches.flatMap(group => group.articles.map(a => <Link key={`${group.id}/${a.id}`} className="card growth-help-card" href={guideHref(group.id, a.id)} preserveState><EditorialIcon src={copy.helpCentre.guideIcon} size={20} className="ico violet"><BookOpen className="ico violet"/></EditorialIcon><h3>{a.title}</h3><p>{copy.helpCentre.readLabel}</p></Link>))}</div>
            {!count && <div className="empty"><EditorialIcon src={copy.helpCentre.guideIcon} size={20} className="ico"><BookOpen className="ico" /></EditorialIcon><p>{copy.helpCentre.empty}</p></div>}
        </>}
        <section className="card growth-help-contact stack">
            <h3>{copy.helpContact.title}</h3>
            {publicView ? <><p>{copy.helpContact.description}</p><div className="row"><Link className="btn" href={applicationUrl('/help-center')}>{copy.helpContact.supportLabel}</Link><Link className="btn outline" href={applicationUrl('/login')}>{copy.helpContact.signInLabel}</Link></div></> :
                <form className="stack" onSubmit={event => { event.preventDefault(); if (!form.processing) form.post(applicationUrl('/help-center/requests')); }}>
                    <label htmlFor="growth-help-message">{copy.helpContact.messageLabel}</label>
                    <textarea id="growth-help-message" rows={4} placeholder={copy.helpContact.messagePlaceholder} maxLength={5000} required value={form.data.details} onChange={event => form.setData('details', event.target.value)} aria-invalid={!!form.errors.details} />
                    {Object.values(form.errors).filter(Boolean).map((error, i) => <p key={i} role="alert">{error}</p>)}
                    <div className="row"><button type="submit" className="btn" disabled={form.processing}>{form.processing ? 'Sending…' : copy.helpContact.submitLabel}</button><Link className="btn outline" href={applicationUrl('/help-center/requests')}>{copy.helpContact.requestsLabel}</Link><Link className="link" href={applicationUrl('/help-center/contact')}>{copy.helpContact.complaintsLabel}</Link></div>
                </form>}
        </section>
    </GrowthLayout>;
}
