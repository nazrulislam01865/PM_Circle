import { Link } from '@inertiajs/react';
import { MessageCircle, Share2, Target } from 'lucide-react';
import { SaveContentAction } from '@/components/community/SaveContentAction';
import { applicationUrl } from '@/lib/application-url';
import { SocialShareDialog } from '@/components/pm/SocialShareDialog';
import { ReactionPicker } from '@/components/home/HomeEngagement';
import { useScenarioBookmark } from './useScenarioBookmark';
import { useScenarioClosed } from './useScenarioDeadline';
import { ScenarioImage } from './ScenarioImage';
import { ScenarioPublicationMeta } from './ScenarioPublicationMeta';
import type { LibraryScenario } from './ScenarioLibraryCard';

export type GrowthScenario = LibraryScenario & {
    difficulty?: string;
    minutes?: number;
    viewer_completed?: boolean;
    viewer_score?: number | null;
};
export function ChallengeArt({
    scenario,
    tone = 0,
}: {
    scenario: Pick<GrowthScenario, 'title' | 'id' | 'topics' | 'daily_slot' | 'cover_image_path'>;
    tone?: number;
}) {
    return (
        <div className={'art m' + (tone % 5) + ' gc-art'}>
            <span aria-hidden="true">
                <Target className="ico" />
                {scenario.topics?.[0] || 'Daily Challenge'}
            </span>
            {scenario.cover_image_path && <ScenarioImage scenario={scenario} loading="lazy" />}
        </div>
    );
}
export function GrowthScenarioCard({
    scenario,
    href,
    signedIn,
    current,
    canInteract,
    onJoin,
    tone,
}: {
    scenario: GrowthScenario;
    href: string;
    signedIn: boolean;
    current: boolean;
    canInteract: boolean;
    onJoin: (s: string) => void;
    tone: number;
}) {
    const link = applicationUrl(href);
    const completed = signedIn && Boolean(scenario.viewer_completed);
    const saved = Boolean(scenario.viewer_bookmarked);
    const bookmark = useScenarioBookmark(scenario.id, saved, canInteract, onJoin);
    const closed = useScenarioClosed(scenario.status, scenario.expires_at);
    return (
        <article className="card article">
            <Link href={link} tabIndex={-1} aria-hidden="true">
                <ChallengeArt scenario={scenario} tone={tone} />
            </Link>
            <div className="between">
                <span className="tag">{scenario.topics?.[0] || 'Daily Challenge'}</span>
                <SaveContentAction saved={saved} busy={bookmark.busy} onToggle={bookmark.toggle}
                    subject="scenario" className="icon gc-save" />
            </div>
            <Link href={link}>
                <h3>{scenario.title}</h3>
            </Link>
            <p>{scenario.summary}</p>
            <div className="meta">
                <time dateTime={scenario.published_at}>
                    {new Date(scenario.published_at).toLocaleDateString('en-US', {
                        timeZone: 'Asia/Dhaka',
                        month: 'short',
                        day: 'numeric',
                    })}
                </time>
                {scenario.difficulty && (
                    <>
                        · <span>{scenario.difficulty}</span>
                    </>
                )}
                {Boolean(scenario.minutes) && (
                    <>
                        · <span>{scenario.minutes} min</span>
                    </>
                )}
            </div>
            <span className={'tag ' + (completed ? 'green' : 'ink')}>
                {completed
                    ? scenario.viewer_score != null
                        ? 'Completed · ' + scenario.viewer_score + ' pts'
                        : 'Completed'
                    : current
                      ? 'Today'
                      : closed
                        ? 'Closed'
                        : 'Available'}
            </span>
            <div className="gc-card-tools">
                {scenario.expires_at && <ScenarioPublicationMeta scenario={scenario} />}
                <div className="row gc-card-actions">
                    <ReactionPicker endpoint={`/scenarios/${scenario.id}/reactions`} initial={scenario.viewer_reaction}
                        total={scenario.reactions_count} canInteract={canInteract} onJoin={onJoin} label="scenario" showZeroCount />
                    <Link className="link" href={link}>
                        <MessageCircle className="ico" aria-hidden="true" /> {scenario.responses_count}
                        <span className="sr-only"> responses</span>
                    </Link>
                    <SocialShareDialog href={`/scenarios/${encodeURIComponent(scenario.slug)}`} title={scenario.title}
                        trigger={<button className="icon" type="button" aria-label="Share"><Share2 className="ico" /></button>} />
                </div>
            </div>
            {bookmark.error && <p role="alert">{bookmark.error}</p>}
        </article>
    );
}
