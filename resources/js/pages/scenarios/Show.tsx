import type challengePage from '@/data/daily-challenge.json';
import { CommentMentionText } from '@/components/community/CommentMentionText';
import { Head, Link, router } from '@inertiajs/react';
import { Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { applicationUrl } from '@/lib/application-url';
import { useApplicationPage } from '@/hooks/use-application-page';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { SocialShareDialog } from '@/components/pm/SocialShareDialog';
import { JoinCommunityDialog, ReactionPicker, type ReactionType } from '@/components/home/HomeEngagement';
import { GrowthCommentComposer as CommentComposer } from '@/components/community/GrowthCommentComposer';
import { CommunityDiscussionSection } from '@/components/community/growth/CommunityDiscussionSection';
import { GrowthCommentFrame } from '@/components/community/growth/GrowthComment';
import { CommentEngagementActions } from '@/components/community/CommentEngagementActions';
import { SaveContentAction } from '@/components/community/SaveContentAction';
import { ScenarioPublicationMeta } from '@/components/scenarios/ScenarioPublicationMeta';
import { ChallengeArt } from '@/components/scenarios/GrowthScenarioCard';
import { useScenarioClosed } from '@/components/scenarios/useScenarioDeadline';
import { useScenarioBookmark } from '@/components/scenarios/useScenarioBookmark';
import {
    GrowthAssessment,
    GrowthResponseForm,
    type OwnAnswer,
    type ResponseDraft,
} from '@/components/scenarios/GrowthChallengeResponse';
import { ContentActionMenu } from '@/components/community/ContentActionMenu';
import type { CommentMention } from '@/components/community/commentMentions';
import '../../../css/pm-growth-challenge.css';

type Scenario = {
    id: number;
    slug: string;
    title: string;
    summary: string;
    situation: string;
    known_facts: string[];
    topics: string[];
    difficulty: string;
    focus: string;
    minutes: number;
    published_at: string;
    status: 'published' | 'closed';
    ai_generated?: boolean;
    daily_slot?: string | null;
    cover_image_path?: string | null;
    expires_at?: string | null;
    viewer_bookmarked?: boolean;
    viewer_reaction?: ReactionType | null;
    reactions_count?: number;
};
type WallItem = {
    id: number;
    body: string;
    visibility?: string | null;
    mentions?: CommentMention[] | null;
    viewer_is_author?: boolean;
    created_at: string;
    reactions_count?: number;
    reactions?: { type: ReactionType }[];
    user?: { id: number; name: string; profile?: { role?: string; avatar_path?: string | null } | null };
    replies?: WallItem[];
};
type Props = {
    content: typeof challengePage;
    scenario: Scenario;
    responses: {
        data: WallItem[];
        total?: number;
        next_page_url: string | null;
        prev_page_url: string | null;
    };
    ownAnswer: OwnAnswer | null;
    draft: ResponseDraft | null;
    reviewAvailable: boolean;
    related: { id: number; slug: string; title: string; difficulty?: string }[];
    assessmentCriteria?: { description: string; max_points: number }[];
};
function WallCard({
    item,
    scenario,
    canReact,
    refresh,
    member,
    onJoin,
}: {
    item: WallItem;
    scenario: Scenario;
    canReact: boolean;
    refresh: () => void;
    member?: { id: number; name: string; avatar_path?: string | null } | null;
    onJoin: (action: string) => void;
}) {
    const [replyTo, setReplyTo] = useState<WallItem | null>(null);
    const anon = item.visibility === 'anonymous';
    const author = anon ? 'Anonymous professional' : item.user?.name || 'Member';
    const mine = item.viewer_is_author || Boolean(member && member.id === item.user?.id);
    function replyToItem(target: WallItem) {
        if (!canReact) { onJoin('reply to a challenge response'); return; }
        setReplyTo((old) => old?.id === target.id ? null : target);
    }
    // Replies always attach to the top-level response (item.id); replying to a reply mentions its author.
    const composer = (target: WallItem) =>
        canReact && replyTo?.id === target.id ? (
            <CommentComposer key={target.id} compact parentId={item.id} allowMedia={false} maxLength={10000} unicodeLimit
                avatarName={member?.name ?? 'Member'} avatarSrc={member?.avatar_path} canInteract onJoin={onJoin} onCancel={() => setReplyTo(null)}
                replyToName={target.visibility === 'anonymous' ? undefined : target.user?.name}
                replyToUserId={target.visibility === 'anonymous' ? undefined : target.user?.id}
                replyToCommentId={target.id} placeholder="Reply publicly" submitLabel="Reply"
                onSubmitText={async (body, mentions) => {
                    const response = await fetch(applicationUrl(`/scenarios/${scenario.id}/responses`), {
                        method: 'POST', credentials: 'same-origin',
                        headers: { Accept: 'application/json', 'Content-Type': 'application/json',
                            'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' },
                        body: JSON.stringify({ body, mentions, parent_id: item.id, reply_to_id: target.id }),
                    });
                    if (!response.ok) throw new Error('Could not save this reply. Please try again.');
                    setReplyTo(null);
                    refresh();
                }}
            />
        ) : null;
    return (
        <>
            <GrowthCommentFrame id={'response-' + item.id}
                authorName={author} avatarSrc={anon ? null : item.user?.profile?.avatar_path}
                authorRole={anon ? null : item.user?.profile?.role}
                createdAt={item.created_at} body={item.body} mentions={item.mentions}
                menu={mine && <ContentActionMenu kind="answer" endpoint={'/scenarios/' + scenario.id + '/responses/' + item.id} isOwner onDeleted={refresh} />}>
                {item.visibility === 'private' ? <small>Only me</small> : <CommentEngagementActions endpoint={`/scenarios/${scenario.id}/responses/${item.id}/reactions`}
                    initial={item.reactions?.[0]?.type ?? null} total={item.reactions_count ?? 0} canInteract={canReact}
                    onJoin={onJoin} onReply={() => replyToItem(item)} replying={replyTo?.id === item.id} showReply={canReact} />}
                {composer(item)}
            </GrowthCommentFrame>
            {item.replies?.map((r) => {
                const ranon = r.visibility === 'anonymous';
                const rmine = r.viewer_is_author || Boolean(member && member.id === r.user?.id);
                return (
                    <GrowthCommentFrame key={r.id} id={'response-' + r.id} nested
                        authorName={ranon ? 'Anonymous professional' : r.user?.name ?? 'Member'}
                        avatarSrc={ranon ? null : r.user?.profile?.avatar_path}
                        authorRole={ranon ? null : r.user?.profile?.role}
                        createdAt={r.created_at} body={r.body} mentions={r.mentions}
                        menu={rmine && <ContentActionMenu kind="answer" endpoint={'/scenarios/' + scenario.id + '/responses/' + r.id} isOwner onDeleted={refresh} />}>
                        <CommentEngagementActions endpoint={`/scenarios/${scenario.id}/responses/${r.id}/reactions`}
                            initial={r.reactions?.[0]?.type ?? null} total={r.reactions_count ?? 0} canInteract={canReact}
                            onJoin={onJoin} onReply={() => replyToItem(r)} replying={replyTo?.id === r.id} showReply={canReact} />
                        {composer(r)}
                    </GrowthCommentFrame>
                );
            })}
        </>
    );
}
export default function Show({
    content,
    scenario,
    responses,
    ownAnswer,
    draft,
    reviewAvailable,
    related = [],
    assessmentCriteria = [],
}: Props) {
    const { auth, memberShell, emailVerificationRequired } = useApplicationPage<{
        auth: {
            user: {
                id: number;
                name: string;
                avatar_path?: string | null;
                is_admin?: boolean;
                onboarding_step: number;
                email_verified_at?: string | null;
            } | null;
        };
        memberShell?: unknown;
        emailVerificationRequired?: boolean;
    }>().props;
    const member =
        !!auth?.user &&
        !auth.user.is_admin &&
        auth.user.onboarding_step >= 3 &&
        (!emailVerificationRequired || !!auth.user.email_verified_at);
    const library = member && memberShell && !auth.user?.is_admin ? '/dashboard/daily-challenge' : '/daily-challenge';
    const scenarioUrl = '/scenarios/' + encodeURIComponent(scenario.slug);
    const [join, setJoin] = useState<string | null>(null);
    const expired = useScenarioClosed(scenario.status, scenario.expires_at);
    const canRespond = member && !expired;
    const bookmark = useScenarioBookmark(scenario.id, Boolean(scenario.viewer_bookmarked), member, setJoin);
    const refresh = () => router.reload({ only: ['ownAnswer', 'responses', 'draft'] });
    useEffect(() => {
        if (ownAnswer?.ai_review_status !== 'queued') return;
        let count = 0;
        const id = window.setInterval(() => {
            if (count++ >= 19) window.clearInterval(id);
            else router.reload({ only: ['ownAnswer', 'responses'] });
        }, 8000);
        return () => window.clearInterval(id);
    }, [ownAnswer?.id, ownAnswer?.ai_review_status]);
    const wall = responses.data; // Private follow-ups are included by the server for their author only.
    // Published generated challenges store the approved learner prompt as their final paragraph.
    const situation = scenario.situation
        .split(/\n\s*\n/)
        .map((x) => x.trim())
        .filter(Boolean);
    const last = situation.at(-1);
    const prompt =
        last && situation.length > 1 && (scenario.ai_generated || last.endsWith('?'))
            ? situation.pop()
            : scenario.focus?.trim().endsWith('?')
              ? scenario.focus.trim()
              : null;

    return (
        <GrowthLayout mainClassName="reader gc-reader">
            <Head title={scenario.title + ' · PMwaypoint'} />
            <Link className="link" href={applicationUrl(library)}>
                {content.detail.libraryLabel}
            </Link>
            <div className="spacer" />
            <div className="between">
                <div className="chiprow">
                    {scenario.topics.map((t) => (
                        <span className="tag" key={t}>
                            {t}
                        </span>
                    ))}
                    {scenario.difficulty && <span className="tag ink">{scenario.difficulty}</span>}
                </div>
                <div className="row">
                    <SaveContentAction saved={Boolean(scenario.viewer_bookmarked)} busy={bookmark.busy}
                        onToggle={bookmark.toggle} subject="scenario" className="icon gc-save" />
                    <SocialShareDialog
                        href={scenarioUrl}
                        title={scenario.title}
                        trigger={
                            <button type="button" className="icon" aria-label="Share">
                                <Share2 className="ico" />
                            </button>
                        }
                    />
                </div>
            </div>
            {bookmark.error && <p role="alert">{bookmark.error}</p>}
            <h1>{scenario.title}</h1>
            <div className="meta">
                <span>{content.detail.byline}</span>
                {scenario.ai_generated && <span>{content.detail.aiLabel}</span>}
                <ScenarioPublicationMeta scenario={scenario} detail />
                {scenario.minutes ? scenario.minutes + ' min · ' : ''}{content.detail.genreLabel}
            </div>
            <ChallengeArt scenario={scenario} tone={scenario.id} />
            <ReactionPicker key={`reaction-${scenario.id}`} endpoint={`/scenarios/${scenario.id}/reactions`}
                initial={scenario.viewer_reaction ?? null} total={scenario.reactions_count ?? 0}
                canInteract={canRespond} onJoin={setJoin} label="scenario" />
            <article>
                <h2>{content.detail.situationTitle}</h2>
                {situation.map((p, i) => (
                    <p key={i}>{p}</p>
                ))}
                {!!scenario.known_facts?.length && (
                    <ul className="gc-facts">
                        {scenario.known_facts.map((f, i) => (
                            <li key={i}>{f}</li>
                        ))}
                    </ul>
                )}
                <div className="card subtle">
                    <h3>{content.detail.questionTitle}</h3>
                    <p>
                        {prompt ||
                            content.detail.fallbackPrompt}
                    </p>
                    {!!assessmentCriteria.length && (
                        <details>
                            <summary>{content.detail.criteriaLabel}</summary>
                            <ul className="gc-facts">
                                {assessmentCriteria.map((c, i) => (
                                    <li key={i}>
                                        {c.description} ({c.max_points} points)
                                    </li>
                                ))}
                            </ul>
                        </details>
                    )}
                </div>
            </article>
            <div className="card mintcard">
                <h3>{content.detail.takeawayTitle}</h3>
                <p>{scenario.summary}</p>
            </div>
            <h2 className="gc-response-title">{content.response.title}</h2>
            {ownAnswer ? (
                <>
                    <div className="card">
                        <div className="between">
                            <span className="tag green">{content.response.submittedLabel}</span>
                            <small>{ownAnswer.visibility ?? 'public'}</small>
                            <ContentActionMenu
                                kind="answer"
                                endpoint={'/scenarios/' + scenario.id + '/responses/' + ownAnswer.id}
                                isOwner
                                onDeleted={refresh}
                            />
                        </div>
                        <p className="gc-body"><CommentMentionText body={ownAnswer.body}/></p>
                    </div>
                    <GrowthAssessment answer={ownAnswer} />
                    {canRespond && <GrowthResponseForm key={`followup-${scenario.id}`} scenarioId={scenario.id}
                        draft={null} reviewAvailable={false} followUp defaultVisibility={ownAnswer.visibility ?? 'public'}
                        avatarName={auth.user?.name ?? 'Member'} avatarSrc={auth.user?.avatar_path} />}
                </>
            ) : canRespond ? (
                <GrowthResponseForm
                    key={`response-${scenario.id}`}
                    scenarioId={scenario.id}
                    draft={draft}
                    reviewAvailable={reviewAvailable}
                    avatarName={auth.user?.name ?? 'Member'}
                    avatarSrc={auth.user?.avatar_path}
                />
            ) : (
                <div className="card">
                    <p>
                        {expired
                            ? content.response.closedText
                            : auth.user
                              ? content.response.onboardingText
                              : content.response.guestText}
                    </p>
                    {!expired && !auth.user && (
                        <>
                            <div className="spacer" />
                            <div className="row gc-guest-actions">
                                <Link className="btn" href={applicationUrl('/register')}>{content.response.joinLabel}</Link>
                                <Link className="link" href={applicationUrl('/login')}>{content.response.loginLabel}</Link>
                            </div>
                        </>
                    )}
                </div>
            )}
            <CommunityDiscussionSection id="scenario-responses" title={content.discussion.title}
                count={ownAnswer || wall.length ? <>{responses.total ?? wall.length} {content.discussion.countLabel}</> : undefined}>
            {ownAnswer || wall.length ? (
                <>
                    <div className="stack gc-wall">
                        {wall.map((item) => (
                            <WallCard
                                key={item.id}
                                item={item}
                                scenario={scenario}
                                canReact={canRespond}
                                refresh={refresh}
                                member={auth.user}
                                onJoin={setJoin}
                            />
                        ))}
                    </div>
                    {!wall.length && <div className="empty">{content.discussion.emptyText}</div>}
                    {(responses.prev_page_url || responses.next_page_url) && <nav aria-label="Perspective pages" className="row">
                        {responses.prev_page_url && (
                            <Link className="btn outline" href={applicationUrl(responses.prev_page_url + '#scenario-responses')}>
                                {content.discussion.previousLabel}
                            </Link>
                        )}
                        {responses.next_page_url && (
                            <Link className="btn outline" href={applicationUrl(responses.next_page_url + '#scenario-responses')}>
                                {content.discussion.moreLabel}
                            </Link>
                        )}
                    </nav>}
                </>
            ) : (
                <div className="empty">{content.discussion.lockedText}</div>
            )}
            </CommunityDiscussionSection>
            {related.length > 0 && (
                <section className="card" aria-label={content.detail.relatedTitle}>
                    <h2>{content.detail.relatedTitle}</h2>
                    <ul className="gc-facts">{related.map((entry) => (
                        <li key={entry.id}><Link className="link" href={applicationUrl(
                            (library === '/daily-challenge' ? '/scenarios' : library) + '/' + encodeURIComponent(entry.slug)
                        )}>
                            {entry.title}
                        </Link></li>
                    ))}</ul>
                </section>
            )}
            <JoinCommunityDialog action={join} onClose={() => setJoin(null)} hasAccount={!!auth.user} />
        </GrowthLayout>
    );
}
