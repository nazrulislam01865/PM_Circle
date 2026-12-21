import { applicationUrl } from '@/lib/application-url';
import { ContentSkeleton } from '@/components/loading/ContentSkeleton';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ChevronDown,
    ChevronRight,
    RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type PostPreview } from '@/components/community/PostCard';
import { VirtualizedFeed } from '@/components/community/VirtualizedFeed';
import { useSlidingFeed, type FeedPage } from '@/hooks/community/useSlidingFeed';
import { JoinCommunityDialog } from '@/components/home/HomeEngagement';
import { GrowthCompose } from '@/components/community/growth/GrowthCompose';
import { GrowthAside } from '@/components/community/growth/GrowthAside';
import { GrowthPost } from '@/components/community/growth/GrowthPost';
import '../../../css/pm-growth-community.css';
import { FeedScopeTabs, type FeedScope, type FeedScopeCounts } from '@/components/community/FeedScopeTabs';
import { useFeedScopeCounts } from '@/hooks/community/useFeedScopeCounts';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';

import { PostCheckCard, PrivatePostPagination, type PostCheckFeedData } from '@/components/community/PostCheckCard';
import { usePostCheckFeed } from '@/hooks/community/usePostCheckFeed';
import type { DashboardShellData } from '@/types/dashboard';

const emptyChecks: PostCheckFeedData = {
    posts: [], restricted_count: 0, private_count: 0, violation_count: 0, blocked_until: null,
    restriction_policy: { threshold: 0, window_days: 0, duration_days: 0 },
};

type Props = {
    posts: FeedPage<PostPreview>;
    activeTopic: string;
    virtualFeedEnabled: boolean;
    feedTab: FeedScope;
    feedScopeCounts: FeedScopeCounts;
    search?: string | null;
    postChecks?: PostCheckFeedData | null;
    flashStatus?: string | null;
    growthTopics: string[]; growthFormats: string[]; growthFilters: {tag:string;sort:string;view:string}; growthNews?: {slug:string;title:string}|null;
    todayScenario?: {
        id: number;
        slug: string;
        title: string;
        summary: string;
    } | null;
};

export default function Feed({ posts, activeTopic, feedTab, feedScopeCounts, search, growthTopics, growthFormats, growthFilters,growthNews,todayScenario, virtualFeedEnabled, postChecks, flashStatus }: Props) {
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
    const [searchTerm, setSearchTerm] = useState(search ?? '');

    useEffect(() => setSearchTerm(search ?? ''), [search]);

    const feed = useSlidingFeed(posts, { tab: feedTab, topic: activeTopic, search, context: 'community', tag:growthFilters.tag, sort:growthFilters.sort, growthView:growthFilters.view, viewerId: auth?.user?.id ?? 0 });
    const { counts, updateSaved, updateHidden } = useFeedScopeCounts(feedScopeCounts);
    const [newPostsAvailable, setNewPostsAvailable] = useState(false);
    const onCheckCompleted = useCallback(() => setNewPostsAvailable(true), []);
    const initialChecks = !isGuest && postChecks ? postChecks : emptyChecks;
    const { postChecks: checks, refreshCheckFeed } = usePostCheckFeed(initialChecks, onCheckCompleted);
    const privateTab = feedTab === 'private';
    const visibleChecking = checks.posts.filter(post => privateTab
        ? true
        : (feedTab === 'all' || feedTab === 'mine') && activeTopic === 'All' && !search && post.status !== 'restricted' && post.status !== 'rejected');
    const params = (extra:Record<string,string> = {}) => Object.fromEntries(Object.entries({tab:feedTab,topic:activeTopic==='All'?'':activeTopic,search:search??'',tag:growthFilters.tag,sort:growthFilters.sort==='newest'?'':growthFilters.sort,view:growthFilters.view,...extra}).filter(([,v])=>v!==''));
    const hrefFor = (tab:FeedScope) => '/community?'+new URLSearchParams(tab==='private'?{tab}:params({tab}));
    const navigate = (extra:Record<string,string>) => router.get(applicationUrl('/community'),params(extra),{preserveState:true, preserveScroll:true,replace:true});
    const searchTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
    useEffect(()=>()=>clearTimeout(searchTimer.current),[feedTab,activeTopic,growthFilters.tag,growthFilters.sort,growthFilters.view]);
    const chooseTopic=(t:string)=>navigate({tag:t,tab:privateTab?'all':feedTab});
    const member=!isGuest&&memberShell&&postChecks?memberShell:null;
    const showOwnTools=Boolean(member);
    return (
        <GrowthLayout mainClassName="gc-community">
            <Head title="Community · PMwaypoint" />
            <div className="wrap">
                <div className="intro"><h1>Grow together</h1><p>Learn from real experiences. Ask questions, share ideas and meet professionals.</p></div>
                <div className="split"><div className="stack gc-stream">
                    {!privateTab && <GrowthCompose member={member} locked={Boolean(checks.blocked_until&&new Date(checks.blocked_until).getTime()>Date.now())} topics={growthTopics} formats={growthFormats} onJoin={setJoinAction}/>}
                    {showOwnTools && <CommunityComposer postChecks={checks} flashStatus={flashStatus} privateTab={privateTab}/>}
                    <nav className="tabs" aria-label="Conversation views">{(isGuest?[['latest','Latest']]:[['for-you','For you'],['latest','Latest'],['following','Following']]).map(([v,label])=><button key={v} className={(feedTab==='following'?v==='following':feedTab==='all'&&v===(growthFilters.view||(!isGuest?'for-you':'latest')))?'active':''} onClick={()=>navigate({tab:v==='following'?'following':'all',view:v==='following'?'latest':v})}>{label}</button>)}</nav>
                    {!privateTab && <form role="search" className="filters" onSubmit={e=>{e.preventDefault();clearTimeout(searchTimer.current);navigate({search:searchTerm.trim()});}}>
                        <input type="search" maxLength={80} aria-label="Search conversations" placeholder="Search conversations" value={searchTerm} onChange={e=>{const next=e.target.value;setSearchTerm(next);clearTimeout(searchTimer.current);searchTimer.current=setTimeout(()=>navigate({search:next.trim()}),350);}}/>
                        <select aria-label="Post type" value={activeTopic} onChange={e=>navigate({topic:e.target.value})}><option value="All">All post types</option>{Array.from(new Set([...growthFormats,'Poll',...(activeTopic!=='All'?[activeTopic]:[])])).map(x=><option key={x}>{x}</option>)}</select>
                        <select aria-label="Topic" value={growthFilters.tag} onChange={e=>chooseTopic(e.target.value)}><option value="">All topics</option>{Array.from(new Set([...growthTopics,...(growthFilters.tag?[growthFilters.tag]:[])])).map(t=><option key={t}>{t}</option>)}</select>
                        <select aria-label="Sort" value={growthFilters.sort} onChange={e=>navigate({sort:e.target.value})}><option value="newest">Newest</option><option value="liked">Most liked</option></select>
                    </form>}
                    {showOwnTools && (privateTab || ['mine','saved','hidden'].includes(feedTab)) && <FeedScopeTabs active={feedTab} counts={{...counts,private:checks.private_count}} showPrivate hrefFor={hrefFor}/>}
                        {!isGuest && !privateTab && newPostsAvailable && <div className="pm-load-more-center"><button type="button" className="pm-btn-load-more" onClick={() => {
                            router.reload({ only: ['posts', 'feedScopeCounts', 'postChecks', 'flashStatus'], onSuccess: () => setNewPostsAvailable(false) });
                        }}>Refresh discussions</button></div>}
                        {!isGuest && memberShell && visibleChecking.length > 0 && <div className="pm-dash-posts pm-community-post-checks">
                            {visibleChecking.map(post => <PostCheckCard key={post.id} post={post}
                                owner={memberShell.member} blockedUntil={checks.blocked_until} onRefresh={() => { void refreshCheckFeed(); }}/>)}
                        </div>}
                        {privateTab && visibleChecking.length === 0 && <div className="pm-panel pm-empty"><p>No private posts yet. Posts waiting for review or retry will appear here.</p><Link href={applicationUrl(hrefFor('all'))} className="pm-button pm-button-sm">View all discussions</Link></div>}
                        {privateTab && <PrivatePostPagination checks={checks} href={hrefFor('private')}/>}
                        {/* Server-hydrated, measured sliding window. */}
                        {!privateTab && (feed.items.length ? (
                            <VirtualizedFeed items={feed.items} onNearEnd={feed.loadMore}
                                className="gc-post-list" enabled={virtualFeedEnabled}
                                renderItem={post => <>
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
                            <div className="pm-panel pm-empty"><p>{feedTab === 'saved' ? 'No saved posts yet. Use Save on a discussion to find it here.' : feedTab === 'hidden' ? 'No hidden posts. Posts you hide will appear here until you unhide them.' : 'No discussions found in this topic. Try another search or category.'}</p></div>
                        ) : null)}
                        {!privateTab && (feed.hasMore || feed.loading || feed.error) && (
                            <div className="pm-load-more-center" aria-live="polite">
                                {feed.error ? (
                                    <button type="button" className="pm-btn-load-more" onClick={feed.retry}>
                                        <RefreshCw size={16} /> {feed.restart ? "Refresh feed" : "Retry loading posts"}
                                    </button>
                                ) : feed.loading ? <ContentSkeleton fragment="post-more" label="Loading discussions" />
                                    : <button type="button" className="pm-btn-load-more" onClick={feed.loadMore}>
                                        Load more discussions <ChevronDown size={16} />
                                    </button>}
                            </div>
                        )}
                    </div>

                    <GrowthAside posts={privateTab||feedTab==='hidden'?[]:feed.items} member={member} topics={growthTopics} choose={chooseTopic} scenario={todayScenario} story={growthNews} onJoin={setJoinAction}/>
                </div>{showOwnTools&&<details className="gc-manage"><summary>Manage my conversations</summary><FeedScopeTabs active={feedTab} counts={{...counts,private:checks.private_count}} showPrivate hrefFor={hrefFor}/></details>}<div className="spacer"/></div>
            <JoinCommunityDialog action={joinAction} onClose={() => setJoinAction(null)} hasAccount={Boolean(auth?.user)} />
        </GrowthLayout>
    );
}

/** Reuse the homepage composer and retain the existing posting restriction policy. */
function CommunityComposer({ postChecks, flashStatus, privateTab }: {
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
