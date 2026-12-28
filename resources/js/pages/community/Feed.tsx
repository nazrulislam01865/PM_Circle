import type communityPublic from '@/data/community-public.json';
import { applicationUrl } from '@/lib/application-url';
import { ContentSkeleton } from '@/components/loading/ContentSkeleton';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    Bookmark,
    ChevronDown,
    EyeOff,
    LockKeyhole,
    Pencil,
    RefreshCw,
    UserRound,
} from 'lucide-react';
import { lazy, useCallback, useMemo, useState } from 'react';
import { type PostPreview } from '@/components/community/PostCard';
import { VirtualizedFeed } from '@/components/community/VirtualizedFeed';
import { useSlidingFeed, type FeedPage } from '@/hooks/community/useSlidingFeed';
import { JoinCommunityDialog } from '@/components/home/HomeEngagement';
import type { PostDraft } from '@/components/community/PostComposerDialog';
import { DeferredInteraction } from '@/components/loading/DeferredInteraction';
import { FeedFilters } from '@/components/community/FeedFilters';
import { DiscussionRow } from '@/components/community/growth/DiscussionRow';
import { GrowthAside, type FocusPost, type NewMember } from '@/components/community/growth/GrowthAside';
import { GrowthPost } from '@/components/community/growth/GrowthPost';
import { FeedPagination } from '@/components/community/FeedPagination';
import '../../../css/pm-growth-community.css';
import type { FeedScope, FeedScopeCounts } from '@/components/community/FeedScopeTabs';
import { useFeedScopeCounts } from '@/hooks/community/useFeedScopeCounts';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';

import { PostCheckCard, PrivatePostPagination, type PostCheckFeedData } from '@/components/community/PostCheckCard';
import { usePostCheckFeed } from '@/hooks/community/usePostCheckFeed';
import type { DashboardShellData, FeedFilterValues } from '@/types/dashboard';

const PostComposerDialog = lazy(() => import('@/components/community/PostComposerDialog').then(module => ({ default: module.PostComposerDialog })));

const emptyChecks: PostCheckFeedData = {
    posts: [], restricted_count: 0, private_count: 0, violation_count: 0, blocked_until: null,
    restriction_policy: { threshold: 0, window_days: 0, duration_days: 0 },
};

type Props = {
    content: Omit<typeof communityPublic, 'banner'> & {banner: Omit<typeof communityPublic.banner, 'image'> & {image: string | null}};
    posts: FeedPage<PostPreview> & { current_page?: number; last_page?: number };
    activeTopic: string;
    virtualFeedEnabled: boolean;
    feedTab: FeedScope;
    feedScopeCounts: FeedScopeCounts;
    search?: string | null;
    postChecks?: PostCheckFeedData | null;
    flashStatus?: string | null;
    drafts?: PostDraft[];
    growthTopics: string[]; growthFormats: string[]; topicCounts?: Record<string, number>; focusPost?: FocusPost | null; newMembers?: NewMember[]; growthFilters: {tag:string;sort:string;view:string};
};

export default function Feed({ content, posts, activeTopic, feedTab, feedScopeCounts, search, growthTopics, growthFormats, growthFilters, topicCounts = {}, focusPost, newMembers = [], virtualFeedEnabled, postChecks, flashStatus, drafts = [] }: Props) {
    const { auth, emailVerificationRequired, memberShell } = usePage<{
        memberShell?: DashboardShellData | null;
        emailVerificationRequired?: boolean;
        auth: {
            user: {
                id: number;
                is_admin?:boolean; status?:string;
                name: string;
                onboarding_step: number;
                email_verified_at: string | null;
            } | null;
        };
    }>().props;

    const isGuest = !auth?.user || auth.user.is_admin===true || (auth.user.status!=null && auth.user.status!=='active') || auth.user.onboarding_step < 3 || (emailVerificationRequired && !auth.user.email_verified_at);
    const [joinAction, setJoinAction] = useState<string | null>(null);
    const [composing, setComposing] = useState(false);

    // Community is browsed page by page, so nothing is appended as the reader scrolls.
    const onePage = useMemo(() => ({ ...posts, next_cursor: null, previous_cursor: null, has_more: false }), [posts]);
    const feed = useSlidingFeed(onePage, { tab: feedTab, topic: activeTopic, search, context: 'community', tag:growthFilters.tag, sort:growthFilters.sort, growthView:growthFilters.view, viewerId: auth?.user?.id ?? 0 });
    const { counts, updateSaved, updateHidden } = useFeedScopeCounts(feedScopeCounts);
    const [newPostsAvailable, setNewPostsAvailable] = useState(false);
    const onCheckCompleted = useCallback(() => setNewPostsAvailable(true), []);
    const initialChecks = !isGuest && postChecks ? postChecks : emptyChecks;
    const { postChecks: checks, refreshCheckFeed } = usePostCheckFeed(initialChecks, onCheckCompleted);
    const privateTab = feedTab === 'private';
    const visibleChecking = checks.posts.filter(post => privateTab
        ? true
        : feedTab === 'mine' && activeTopic === 'All' && !search && post.status !== 'restricted' && post.status !== 'rejected');
    const view = ['top', 'unanswered'].includes(growthFilters.view) ? growthFilters.view : 'latest';
    const params = (extra: Record<string, string> = {}) => Object.fromEntries(Object.entries({ tab: feedTab, topic: activeTopic, search: search ?? '', tag: growthFilters.tag, view, ...extra })
        .filter(([key, value]) => value !== '' && !(key === 'tab' && value === 'all') && !(key === 'topic' && value === 'All') && !(key === 'view' && value === 'latest')));
    const hrefFor = (next: Record<string, string>) => { const query = new URLSearchParams(next.tab === 'private' ? { tab: 'private' } : params(next)).toString(); return applicationUrl('/community' + (query ? `?${query}` : '')); };
    const applyFilters = (next: FeedFilterValues) => router.get(hrefFor({ topic: next.topic, tag: next.tag, search: next.search }), {}, { preserveState: true, preserveScroll: true, replace: true });
    const member = !isGuest && memberShell && postChecks ? memberShell : null;
    const locked = Boolean(checks.blocked_until && new Date(checks.blocked_until).getTime() > Date.now());
    const start = () => { if (member) setComposing(true); else setJoinAction('start a discussion'); };
    // Browsing uses the compact list. A member's own lists keep full cards, so each post can be managed there.
    const ownList = feedTab !== 'all';
    const views = [['latest', content.filters.latestTab], ['top', content.filters.topTab], ['unanswered', content.filters.unansweredTab]];
    const ownScopes = [
        { tab: 'mine', label: 'My posts', icon: UserRound, count: 0 }, { tab: 'saved', label: 'Saved', icon: Bookmark, count: counts.saved },
        { tab: 'hidden', label: 'Hidden', icon: EyeOff, count: counts.hidden }, { tab: 'private', label: 'Private', icon: LockKeyhole, count: checks.private_count },
    ];
    return (
        <GrowthLayout mainClassName="gc-community">
            <Head title="Community · PMwaypoint" />
            <div className="wrap">
                <div className="intro gc-head"><div><h1>{content.banner.title}</h1><p>{content.banner.description}</p></div>
                    <button type="button" className="btn" aria-haspopup="dialog" disabled={locked} onClick={start}><Pencil size={18} aria-hidden="true"/>{locked ? 'Posting is temporarily paused' : content.feed.startLabel}</button></div>
                {isGuest && (
                    <figure className="gc-guest-editorial">
                        <div className="gc-guest-editorial-media">
                            <img src={content.banner.image || "/images/growth/community/community-team.webp"}
                                alt={content.banner.imageAlt} width={1440} height={960}
                                loading="lazy" decoding="async" />
                        </div>
                    </figure>
                )}
                <div className="gc-columns">
                    <div className="gc-side">
                        <nav className="card gc-side-nav gc-topics" aria-label={content.sidebar.topicsTitle}><h2>{content.sidebar.topicsTitle}</h2>
                            {['', ...growthTopics].map(topic => { const active = !ownList && growthFilters.tag === topic; return <Link key={topic || 'all'} href={hrefFor({ tab: 'all', tag: topic })} preserveState preserveScroll className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}><span>{topic || content.filters.allTopics}</span><small>{topicCounts[topic || 'All'] ?? 0}</small></Link>; })}</nav>
                        {member && <nav className="card gc-side-nav gc-own" aria-label={content.sidebar.yourPostsTitle}><h2>{content.sidebar.yourPostsTitle}</h2>
                            {ownScopes.map(({ tab, label, icon: Icon, count }) => <Link key={tab} href={hrefFor({ tab, view: '', tag: '', topic: '', search: '' })} preserveState preserveScroll className={feedTab === tab ? 'active' : ''} aria-current={feedTab === tab ? 'page' : undefined}><span><Icon aria-hidden="true"/>{label}</span>{count > 0 && <small>{count}</small>}</Link>)}</nav>}
                    </div>
                    <div className="stack gc-stream">
                    {member && <PostingNotices postChecks={checks} flashStatus={flashStatus} privateTab={privateTab}/>}
                    <nav className="tabs" aria-label={content.filters.viewsLabel}>{views.map(([value, label]) => { const active = !ownList && view === value; return <Link key={value} href={hrefFor({ tab: 'all', view: value })} preserveState preserveScroll className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}>{label}</Link>; })}</nav>
                    {!privateTab && <FeedFilters labels={content.filters} sortable={false} values={{ topic: activeTopic, tag: growthFilters.tag, sort: 'newest', search: search ?? '' }} formats={growthFormats} topics={growthTopics} onChange={applyFilters}/>}
                        {!isGuest && !privateTab && newPostsAvailable && <div className="pm-load-more-center"><button type="button" className="pm-btn-load-more" onClick={() => {
                            router.reload({ only: ['posts', 'feedScopeCounts', 'postChecks', 'flashStatus'], onSuccess: () => setNewPostsAvailable(false) });
                        }}>{content.feed.refreshLabel}</button></div>}
                        {!isGuest && memberShell && visibleChecking.length > 0 && <div className="pm-dash-posts pm-community-post-checks">
                            {visibleChecking.map(post => <PostCheckCard key={post.id} post={post}
                                owner={memberShell.member} blockedUntil={checks.blocked_until} onRefresh={() => { void refreshCheckFeed(); }}/>)}
                        </div>}
                        {privateTab && visibleChecking.length === 0 && <div className="pm-panel pm-empty"><p>{content.feed.privateEmptyText}</p><Link href={hrefFor({ tab: 'all' })} className="pm-button pm-button-sm">{content.feed.viewAllLabel}</Link></div>}
                        {privateTab && <PrivatePostPagination checks={checks} href="/community?tab=private"/>}
                        {/* Server-hydrated, measured sliding window. */}
                        {!privateTab && (feed.items.length ? (
                            <VirtualizedFeed items={feed.items} onNearEnd={feed.loadMore}
                                className={ownList ? 'gc-post-list' : 'gc-rows'} estimateHeight={ownList ? undefined : 165} enabled={virtualFeedEnabled}
                                renderItem={post => !ownList ? <DiscussionRow post={post} needsReplyLabel={content.feed.needsReplyLabel} isGuest={Boolean(isGuest)} onJoin={setJoinAction}
                                    onReactionChange={(reaction, count, counts, version) => feed.updateItem(post.id, current => version != null && current.engagement_version != null && version < current.engagement_version ? {} : { viewer_reaction: reaction, reactions_count: count, reaction_breakdown: counts, engagement_version: version ?? current.engagement_version })}
                                    onCommentAdded={count => feed.updateItem(post.id, current => ({ comments_count: count ?? current.comments_count + 1 }))}
                                    onSavedChange={saved => { updateSaved(Boolean(post.viewer_saved), saved, Boolean(post.viewer_hidden)); feed.updateItem(post.id, { viewer_saved: saved }); }}/> : <>
                                    <GrowthPost post={post} isGuest={isGuest} onJoin={setJoinAction}
                                        onReactionChange={(reaction, count, counts, version) => feed.updateItem(post.id, current => version != null && current.engagement_version != null && version < current.engagement_version ? {} : { viewer_reaction: reaction, reactions_count: count, reaction_breakdown: counts, engagement_version: version ?? current.engagement_version })}
                                        onCommentAdded={count => feed.updateItem(post.id, current => ({ comments_count: count ?? current.comments_count + 1 }))}
                                        onSavedChange={saved => {
                                            updateSaved(Boolean(post.viewer_saved), saved, Boolean(post.viewer_hidden));
                                            if (feedTab === 'saved' && !saved) {
                                                feed.removeItem(post.id);
                                                if (counts.saved <= 1) router.get(applicationUrl('/community'), { tab: 'all', ...(activeTopic !== 'All' ? { topic: activeTopic } : {}), ...(search ? { search } : {}) }, { preserveScroll: true });
                                            } else feed.updateItem(post.id, { viewer_saved: saved });
                                        }}
                                        onHiddenChange={hidden => {
                                            updateHidden(Boolean(post.viewer_hidden), hidden, Boolean(post.viewer_saved));
                                            feed.removeItem(post.id);
                                            if (feedTab === 'hidden' && !hidden && counts.hidden <= 1) router.get(applicationUrl('/community'), { tab: 'all', ...(activeTopic !== 'All' ? { topic: activeTopic } : {}), ...(search ? { search } : {}) }, { preserveScroll: true });
                                        }}
                                        onUpdated={updated => {
                                            if (updated.status && updated.status !== 'published') { feed.removeItem(post.id); void refreshCheckFeed(); }
                                            else feed.updateItem(post.id, { ...updated });
                                        }}
                                        onMuteChange={muted => feed.updateItem(post.id, { viewer_muted: muted })} onVoteChanged={(choice, options) => feed.updateItem(post.id, { viewer_vote: choice, poll_options: options })}
                                        onRemoved={() => {
                                            if (post.viewer_hidden) updateHidden(true, false, Boolean(post.viewer_saved));
                                            else if (post.viewer_saved) updateSaved(true, false, false);
                                            feed.removeItem(post.id);
                                        }} />
                                </>} />
                        ) : visibleChecking.length === 0 ? (
                            <div className="pm-panel pm-empty"><p>{feedTab === 'saved' ? content.feed.savedEmptyText : feedTab === 'hidden' ? content.feed.hiddenEmptyText : content.feed.emptyText}</p></div>
                        ) : null)}
                        {!privateTab && <FeedPagination current={posts.current_page ?? 1} last={posts.last_page ?? 1} href={page => hrefFor(page > 1 ? { page: String(page) } : {})}/>}
                    </div>

                    <GrowthAside content={content} browsing={!ownList} focus={focusPost} newMembers={newMembers} member={member} onJoin={setJoinAction}/>
                </div><div className="spacer"/></div>
            {composing && member && !locked && <DeferredInteraction overlay label="post form" onClose={() => setComposing(false)}><PostComposerDialog open onClose={() => setComposing(false)} plan={member.plan}
                initialType="Discussion" initialSubject={growthFilters.tag} returnTo="community" formats={growthFormats} topics={growthTopics} drafts={drafts}/></DeferredInteraction>}
            <JoinCommunityDialog action={joinAction} onClose={() => setJoinAction(null)} hasAccount={Boolean(auth?.user)} />
        </GrowthLayout>
    );
}

/** The result of the last action, and the posting restriction policy while it applies. */
function PostingNotices({ postChecks, flashStatus, privateTab }: {
    postChecks: PostCheckFeedData;
    flashStatus?: string | null;
    privateTab: boolean;
}) {
    const blocked = Boolean(postChecks.blocked_until && new Date(postChecks.blocked_until).getTime() > Date.now());
    const policy = postChecks.restriction_policy;

    return <>
        {flashStatus && <p role="status" className="pm-dashboard-flash">{flashStatus}</p>}
        {(blocked || (privateTab && postChecks.restricted_count > 0)) && <div className="pm-post-check-policy" role="status"><AlertTriangle size={22} aria-hidden="true"/><div>
            <strong>{blocked ? 'Your community posting is temporarily restricted' : 'Posting restriction policy'}</strong>
            <p>{policy.threshold} confirmed violations within {policy.window_days} days trigger a {policy.duration_days}-day posting restriction.</p>
            <small>Confirmed violations in the last {policy.window_days} days: {postChecks.violation_count}.</small>
            <small>Posting, commenting and replying are paused while a restriction is active.</small>
            {blocked && <small>Restriction ends {new Date(postChecks.blocked_until!).toLocaleString()}.</small>}
        </div></div>}
    </>;
}
