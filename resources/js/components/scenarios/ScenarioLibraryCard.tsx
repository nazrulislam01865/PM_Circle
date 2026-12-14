import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { ArrowRight, MessageCircle, Share2 } from 'lucide-react';
import { SaveContentAction } from '@/components/community/SaveContentAction';
import { ScenarioImage } from '@/components/scenarios/ScenarioImage';
import { ReactionPicker, type ReactionType } from '@/components/home/HomeEngagement';
import { SocialShareDialog } from '@/components/pm/SocialShareDialog';
import { ScenarioPublicationMeta } from './ScenarioPublicationMeta';
import { useScenarioClosed } from './useScenarioDeadline';
import { useScenarioBookmark } from './useScenarioBookmark';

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
    reactions_count: number;
    viewer_reaction?: ReactionType | null;
    viewer_bookmarked?: boolean;
};

export function ScenarioLibraryCard({ scenario, featured, canInteract, onJoin, hrefBase = '/scenarios' }: {
    scenario: LibraryScenario;
    featured: boolean;
    canInteract: boolean;
    onJoin: (action: string) => void;
    hrefBase?: string;
}) {
    const link = `${hrefBase}/${encodeURIComponent(scenario.slug)}`;
    const open = !useScenarioClosed(scenario.status, scenario.expires_at);
    const saved = Boolean(scenario.viewer_bookmarked);
    const bookmark = useScenarioBookmark(scenario.id, saved, canInteract, onJoin);
    return <article className={`pm-challenge-item${featured && open ? ' is-featured' : ''}`}>
        <div className="pm-challenge-image" aria-hidden="true">
            <ScenarioImage scenario={scenario} loading={featured ? 'eager' : 'lazy'}/>
        </div>
        <div className="pm-challenge-item-content">
            <div className="pm-challenge-item-kicker">
                {featured && open && <span className="pm-challenge-today">Today's scenario</span>}
                {scenario.topics?.map(topic => <span className="pm-challenge-topic" key={topic}>{topic}</span>)}
                <span>{open ? 'Open discussion' : 'Closed discussion'}</span>
            </div>
            <h2 className="pm-challenge-item-title"><Link href={applicationUrl(link)}>{scenario.title}</Link></h2>
            <ScenarioPublicationMeta scenario={scenario}/>
            <p className="pm-challenge-item-summary">{scenario.summary}</p>
            <div className="pm-challenge-item-bottom">
                <div className="pm-challenge-metrics">
                    <ReactionPicker endpoint={`/scenarios/${scenario.id}/reactions`} initial={scenario.viewer_reaction}
                        total={scenario.reactions_count} canInteract={canInteract} onJoin={onJoin} label="scenario" showZeroCount/>
                    <Link href={applicationUrl(link)}><MessageCircle size={15} aria-hidden="true"/><span>{scenario.responses_count} {scenario.responses_count === 1 ? 'comment' : 'comments'}</span></Link>
                    <SocialShareDialog href={`/scenarios/${encodeURIComponent(scenario.slug)}`} title={scenario.title} trigger={<button type="button"><Share2 size={15} aria-hidden="true"/><span>Share</span></button>}/>
                    <SaveContentAction saved={saved} busy={bookmark.busy} onToggle={bookmark.toggle} subject="scenario" className="" iconSize={15}/>
                </div>
                <Link className="pm-challenge-read" href={applicationUrl(link)}>Read full scenario <ArrowRight size={15} aria-hidden="true"/></Link>
            </div>
            {bookmark.error && <p className="pm-error" role="alert">{bookmark.error}</p>}
        </div>
    </article>;
}
