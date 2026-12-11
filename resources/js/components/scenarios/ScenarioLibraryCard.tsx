import { applicationUrl } from '@/lib/application-url';
import { Link, router } from '@inertiajs/react';
import { ArrowRight, Clock, MessageCircle, Share2 } from 'lucide-react';
import { useState } from 'react';
import { ScenarioImage } from '@/components/scenarios/ScenarioImage';
import { ReactionGlyph, useHomeShare } from '@/components/home/HomeEngagement';

export type LibraryScenario = {
    id: number;
    slug: string;
    title: string;
    summary: string;
    topics: string[];
    status: 'published' | 'closed';
    published_at: string;
    expires_at?: string | null;
    daily_slot?: string | null;
    cover_image_path?: string | null;
    responses_count: number;
    likes_count: number;
    viewer_liked?: boolean;
};

const publicationDate = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });

export function ScenarioLibraryCard({ scenario, featured, canInteract, onJoin, hrefBase = '/scenarios' }: {
    scenario: LibraryScenario;
    featured: boolean;
    canInteract: boolean;
    onJoin: (action: string) => void;
    hrefBase?: string;
}) {
    const link = `${hrefBase}/${encodeURIComponent(scenario.slug)}`;
    const published = new Date(scenario.published_at);
    const validDate = !Number.isNaN(published.getTime());
    const open = scenario.status === 'published' && (!scenario.expires_at || new Date(scenario.expires_at).getTime() > Date.now());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const share = useHomeShare({ href: `/scenarios/${encodeURIComponent(scenario.slug)}`, canInteract, onJoin });
    const like = () => {
        if (!canInteract) { onJoin('like this scenario'); return; }
        if (busy) return;
        setBusy(true);
        setError('');
        const options = { preserveScroll: true, preserveState: true, onError: () => setError('Unable to update your like. Please try again.'), onFinish: () => setBusy(false) };
        const url = `/scenarios/${scenario.id}/reactions`;
        if (scenario.viewer_liked) router.delete(applicationUrl(url), options);
        else router.post(applicationUrl(url), { type: 'like' }, options);
    };
    return <article className={`pm-challenge-item${featured ? ' is-featured' : ''}`}>
        <div className="pm-challenge-image" aria-hidden="true">
            <ScenarioImage scenario={scenario} loading={featured ? 'eager' : 'lazy'}/>
        </div>
        <div className="pm-challenge-item-content">
            <div className="pm-challenge-item-kicker">
                {featured && <span className="pm-challenge-today">Today's scenario</span>}
                {scenario.topics?.map(topic => <span className="pm-challenge-topic" key={topic}>{topic}</span>)}
                <span>{open ? 'Open discussion' : 'Closed discussion'}</span>
            </div>
            <h2 className="pm-challenge-item-title"><Link href={applicationUrl(link)}>{scenario.title}</Link></h2>
            <time className="pm-challenge-item-meta" dateTime={validDate ? published.toISOString() : undefined}><Clock size={15} aria-hidden="true"/>{validDate ? publicationDate.format(published) : 'Publication date unavailable'}</time>
            <p className="pm-challenge-item-summary">{scenario.summary}</p>
            <div className="pm-challenge-item-bottom">
                <div className="pm-challenge-metrics">
                    <button type="button" disabled={busy} className={scenario.viewer_liked ? 'is-selected' : ''} aria-pressed={!!scenario.viewer_liked} aria-label={scenario.viewer_liked ? 'Unlike scenario' : 'Like scenario'} onClick={like}><ReactionGlyph type="like" size={15}/><span>{scenario.likes_count} {scenario.likes_count === 1 ? 'like' : 'likes'}</span></button>
                    <Link href={applicationUrl(link)}><MessageCircle size={15} aria-hidden="true"/><span>{scenario.responses_count} {scenario.responses_count === 1 ? 'comment' : 'comments'}</span></Link>
                    <button type="button" onClick={() => { void share.share(); }}><Share2 size={15} aria-hidden="true"/><span>{share.copied ? 'Copied' : 'Share'}</span></button>
                </div>
                <Link className="pm-challenge-read" href={applicationUrl(link)}>Read full scenario <ArrowRight size={15} aria-hidden="true"/></Link>
            </div>
            {(error || share.error) && <p className="pm-error" role="alert">{error || share.error}</p>}
        </div>
    </article>;
}
