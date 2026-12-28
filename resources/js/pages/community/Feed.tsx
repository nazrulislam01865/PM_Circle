import { PMDropdown } from '@/components/pm/PMDropdown';
import type communityPublic from '@/data/community-public.json';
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
import { GrowthCompose, type PostDraft } from '@/components/community/growth/GrowthCompose';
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
    content: Omit<typeof communityPublic, 'banner'> & {banner: Omit<typeof communityPublic.banner, 'image'> & {image: string | null}};
    posts: FeedPage<PostPreview>;
    activeTopic: string;
    virtualFeedEnabled: boolean;
    feedTab: FeedScope;
    feedScopeCounts: FeedScopeCounts;
    search?: string | null;
    postChecks?: PostCheckFeedData | null;
    flashStatus?: string | null;
    drafts?: PostDraft[];
    growthTopics: string[]; growthFormats: string[]; growthFilters: {tag:string;sort:string;view:string}; growthNews?: {slug:string;title:string}|null;
    todayScenario?: {
        id: number;
        slug: string;
        title: string;
        summary: string;
    } | null;
};

export default function Feed({ content, posts, activeTopic, feedTab, feedScopeCounts, search, growthTopics, growthFormats, growthFilters,growthNews,todayScenario, virtualFeedEnabled, postChecks, flashStatus, drafts = [] }: Props) {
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
                <div className="intro"><h1>{content.banner.title}</h1><p>{content.banner.description}</p></div>
                {isGuest && (
                    <figure className="gc-guest-editorial">
                        <div className="gc-guest-editorial-media">
                            <img src={content.banner.image || "/images/growth/community/community-team.webp"}
                                alt={content.banner.imageAlt} width={1440} height={960}
                                loading="lazy" decoding="async" />
                        </div>
                    </figure>
                )}
                <div className="split"><div className="stack gc-stream">
                    {!privateTab && <GrowthCompose drafts={drafts} member={member} locked={Boolean(checks.blocked_until&&new Date(checks.blocked_until).getTime()>Date.now())} topics={growthTopics} formats={growthFormats} onJoin={setJoinAction}/>}
                    {showOwnTools && <CommunityComposer postChecks={checks} flashStatus={flashStatus} privateTab={privateTab}/>}
                    <nav className="tabs" aria-label={content.filters.viewsLabel}>{(isGuest?[['latest',content.filters.latestTab]]:[['for-you',content.filters.forYouTab],['latest',content.filters.latestTab],['following',content.filters.followingTab]]).map(([v,label])=><button key={v} className={(feedTab==='following'?v==='following':feedTab==='all'&&v===(growthFilters.view||(!isGuest?'for-you':'latest')))?'active':''} onClick={()=>navigate({tab:v==='following'?'following':'all',view:v==='following'?'latest':v})}>{label}</button>)}</nav>
                    {!privateTab && <form role="search" className="filters" onSubmit={e=>{e.preventDefault();clearTimeout(searchTimer.current);navigate({search:searchTerm.trim()});}}>
                        <input type="search" maxLength={80} aria-label={content.filters.searchLabel} placeholder={content.filters.searchLabel} value={searchTerm} onChange={e=>{const next=e.target.value;setSearchTerm(next);clearTimeout(searchTimer.current);searchTimer.current=setTimeout(()=>navigate({search:next.trim()}),350);}}/>
                        <PMDropdown id="community-filter-format" aria-label={content.filters.postTypeLabel} value={activeTopic}
                            onValueChange={topic=>navigate({topic})} placeholder={content.filters.allPostTypes} required
                            options={[{value:'All',label:content.filters.allPostTypes},...Array.from(new Set([...growthFormats,'Poll',...(activeTopic!=='All'?[activeTopic]:[])])).filter(x=>x!=='All').map(x=>({value:x,label:x}))]}/>
                        <PMDropdown id="community-filter-topic" aria-label={content.filters.topicLabel} value={growthFilters.tag?'topic:'+growthFilters.tag:'all'}
                            onValueChange={value=>chooseTopic(value==='all'?'':value.slice(6))} placeholder={content.filters.allTopics} required
                            options={[{value:'all',label:content.filters.allTopics},...Array.from(new Set([...growthTopics,...(growthFilters.tag?[growthFilters.tag]:[])])).filter(Boolean).map(t=>({value:'topic:'+t,label:t}))]}/>
                        <PMDropdown id="community-filter-sort" aria-label={content.filters.sortLabel} value={growthFilters.sort}
                            onValueChange={sort=>navigate({sort})} placeholder={content.filters.newestLabel} required
                            options={[{value:'newest',label:content.filters.newestLabel},{value:'liked',label:content.filters.likedLabel}]}/>
                    </form>}
                    {showOwnTools && (privateTab || ['mine','saved','hidden'].includes(feedTab)) && <FeedScopeTabs active={feedTab} counts={{...counts,private:checks.private_count}} showPrivate hrefFor={hrefFor}/>}
                        {!isGuest && !privateTab && newPostsAvailable && <div className="pm-load-more-center"><button type="button" className="pm-btn-load-more" onClick={() => {
                            router.reload({ only: ['posts', 'feedScopeCounts', 'postChecks', 'flashStatus'], onSuccess: () => setNewPostsAvailable(false) });
                        }}>{content.feed.refreshLabel}</button></div>}
                        {!isGuest && memberShell && visibleChecking.length > 0 && <div className="pm-dash-posts pm-community-post-checks">
                            {visibleChecking.map(post => <PostCheckCard key={post.id} post={post}
                                owner={memberShell.member} blockedUntil={checks.blocked_until} onRefresh={() => { void refreshCheckFeed(); }}/>)}
                        </div>}
                        {privateTab && !feed.items.length && visibleChecking.length === 0 && <div className="pm-panel pm-empty"><p>Only me posts and posts held for review will appear here.</p><Link href={applicationUrl(hrefFor('all'))} className="pm-button pm-button-sm">{content.feed.viewAllLabel}</Link></div>}
                        {privateTab && <PrivatePostPagination checks={checks} href={hrefFor('private')}/>}
                        {/* Server-hydrated, measured sliding window. */}
                        {(feed.items.length ? (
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
                        ) : !privateTab && visibleChecking.length === 0 ? (
                            <div className="pm-panel pm-empty"><p>{feedTab === 'saved' ? content.feed.savedEmptyText : feedTab === 'hidden' ? content.feed.hiddenEmptyText : content.feed.emptyText}</p></div>
                        ) : null)}
                        {(feed.hasMore || feed.loading || feed.error) && (
                            <div className="pm-load-more-center" aria-live="polite">
                                {feed.error ? (
                                    <button type="button" className="pm-btn-load-more" onClick={feed.retry}>
                                        <RefreshCw size={16} /> {feed.restart ? "Refresh feed" : "Retry loading posts"}
                                    </button>
                                ) : feed.loading ? <ContentSkeleton fragment="post-more" label="Loading discussions" />
                                    : <button type="button" className="pm-btn-load-more" onClick={feed.loadMore}>
                                        {content.feed.loadMoreLabel} <ChevronDown size={16} />
                                    </button>}
                            </div>
                        )}
                    </div>

                    <GrowthAside content={content} posts={privateTab||feedTab==='hidden'?[]:feed.items} member={member} topics={growthTopics} choose={chooseTopic} scenario={todayScenario} story={growthNews} onJoin={setJoinAction}/>
                </div>{showOwnTools&&<details className="gc-manage"><summary>{content.feed.manageLabel}</summary><FeedScopeTabs active={feedTab} counts={{...counts,private:checks.private_count}} showPrivate hrefFor={hrefFor}/></details>}<div className="spacer"/></div>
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
