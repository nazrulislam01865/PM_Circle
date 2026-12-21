import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { applicationUrl } from '@/lib/application-url';
import { requestKey } from '@/lib/request-key';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { ArrowLeft, BookOpen, Search } from 'lucide-react';
import { useState } from 'react';
import { searchHelpGuides, visibleHelpGuides } from '@/components/account/helpGuides';

export default function HelpCentre({ publicView = false }: { publicView?: boolean }) {
    const { profileResumeImportsVisible } = usePage<{ profileResumeImportsVisible?: boolean }>().props;
    const [query, setQuery] = useState('');
    const [selected, setSelected] = useState<{ topic: string; article: string } | null>(null);
    const [submissionKey] = useState(() => requestKey());
    const form = useForm({ topic: 'Account & profile', subject: 'Help Center request', details: '', submission_key: submissionKey });
    const topic = visibleHelpGuides(profileResumeImportsVisible).find(g => g.id === selected?.topic);
    const article = topic?.articles.find(a => a.id === selected?.article);
    const matches = searchHelpGuides(query, profileResumeImportsVisible);
    const count = matches.reduce((total, g) => total + g.articles.length, 0);
    const choose = (topic: string, article: string) => { setSelected({ topic, article }); window.scrollTo({ top: 0 }); };
    return <GrowthLayout mainClassName="wrap section">
        <Head title={article?.title ?? 'Help & support'}/>
        <div className="intro"><h1>{article?.title ?? 'Help & support'}</h1><p>{article ? topic?.name : 'Find answers and learn how PMwaypoint works.'}</p></div>
        {article && topic ? <div className="stack">
            <div><button type="button" className="btn outline" onClick={() => { setSelected(null); window.scrollTo({ top: 0 }); }}><ArrowLeft className="ico" /> Help Center</button></div>
            <article className="card stack"><h2>Quick answer</h2><p>{article.quickAnswer}</p><h2>Step by step</h2><ol className="growth-list">{article.steps.map((step, i) => <li key={i}>{step}</li>)}</ol></article>
            {topic.articles.length > 1 && <section className="card stack"><h3>Related guides</h3>{topic.articles.filter(a => a.id !== article.id).map(a => <button key={a.id} type="button" className="btn outline" onClick={() => choose(topic.id, a.id)}>{a.title}</button>)}</section>}
        </div> : <>
            <div className="row growth-search-form"><Search className="ico" /><input type="search" aria-label="Search help" placeholder="Search help" value={query} onChange={e => setQuery(e.target.value)} /></div>
            {query.trim() && <p role="status" aria-live="polite">{count} {count === 1 ? 'guide' : 'guides'} found</p>}
            <div className="grid g2">{matches.flatMap(group => group.articles.map(a => <button type="button" key={`${group.id}/${a.id}`} className="card growth-help-card" onClick={() => choose(group.id, a.id)}><BookOpen className="ico violet"/><h3>{a.title}</h3><p>Read the guide</p></button>))}</div>
            {!count && <div className="empty"><BookOpen className="ico" /><p>No guides found. Try another search or contact support.</p></div>}
        </>}
        <section className="card growth-help-contact stack">
            <h3>Still need help?</h3>
            {publicView ? <><p>Contact support. Include your email so the team can reply.</p><div className="row"><Link className="btn" href={applicationUrl('/contact')}>Contact support</Link><Link className="btn outline" href={applicationUrl('/login')}>Sign in</Link></div></> :
                <form className="stack" onSubmit={event => { event.preventDefault(); if (!form.processing) form.post(applicationUrl('/help-center/requests')); }}>
                    <label htmlFor="growth-help-message">Message</label>
                    <textarea id="growth-help-message" rows={4} placeholder="How can we help?" maxLength={5000} required value={form.data.details} onChange={event => form.setData('details', event.target.value)} aria-invalid={!!form.errors.details} />
                    {Object.values(form.errors).filter(Boolean).map((error, i) => <p key={i} role="alert">{error}</p>)}
                    <div className="row"><button type="submit" className="btn" disabled={form.processing}>{form.processing ? 'Sending…' : 'Send request'}</button><Link className="btn outline" href={applicationUrl('/help-center/requests')}>My support requests</Link></div>
                </form>}
        </section>
    </GrowthLayout>;
}
