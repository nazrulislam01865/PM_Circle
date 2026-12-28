import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl } from '@/lib/application-url';
import { ContentSkeleton } from '@/components/loading/ContentSkeleton';
import { router } from '@inertiajs/react';
import { AlertCircle, Heart, SearchX } from 'lucide-react';
import { PostCheckCard, PrivatePostPagination } from '@/components/community/PostCheckCard';
import { GrowthPost, type GrowthPostPreview } from '@/components/community/growth/GrowthPost';
import '../../../css/pm-growth-prototype.css';
import '../../../css/pm-growth-community.css';
import { FeedScopeTabs } from '@/components/community/FeedScopeTabs';
import type { FeedFilterValues, DashboardFeedProps, DashboardPost, DashboardTab } from '@/types/dashboard';
import { VirtualizedFeed } from '@/components/community/VirtualizedFeed';
import { useSlidingFeed } from '@/hooks/community/useSlidingFeed';
import { usePostCheckFeed } from '@/hooks/community/usePostCheckFeed';
import { useFeedScopeCounts } from '@/hooks/community/useFeedScopeCounts';
import type { PostUpdate } from '@/components/community/PostComposerDialog';
import { FeedFilters } from '@/components/community/FeedFilters';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const noFilters: FeedFilterValues = { topic: 'All', tag: '', sort: 'newest', search: '' };

/** Adapt the existing dashboard feed projection; no additional API or database requests. */
const samplePortraits: Record<string, string> = { 'Sara Ahmed': 'sara', 'Priya Nair': 'priya', 'Daniel Chen': 'daniel' };

function FeedItem({ post, demo, onReactionChange, onCommentAdded, onSavedChange, onHiddenChange, onRemoved, onUpdated, onMuteChange, onVoteChanged }: { post: DashboardPost; demo: boolean; onHiddenChange: (hidden: boolean) => void; onRemoved: () => void; onUpdated: (updated: PostUpdate) => void; onMuteChange: (muted: boolean) => void; onReactionChange: (reaction: DashboardPost['reaction'], count: number, counts: NonNullable<DashboardPost['reactionBreakdown']>, version?: number | null) => void; onCommentAdded: (count?: number) => void; onSavedChange: (saved: boolean) => void; onVoteChanged: (choice: number, options: NonNullable<DashboardPost['pollOptions']>) => void }) {
    const avatar = post.authorAvatar || (demo && samplePortraits[post.author]
        ? `/images/dashboard/${samplePortraits[post.author]}.webp` : null);
    const preview: GrowthPostPreview = {
        id: post.id, title: post.title, body: post.body, image_path: post.image_path,
        tags: post.tags, ai_generated: post.aiGenerated, viewer_follows: post.viewerFollows, comments_closed: post.commentsClosed,
        topic: post.topic, published_at: post.publishedAt,
        comments_count: post.comments, reactions_count: post.reactions, reaction_breakdown: post.reactionBreakdown, engagement_version: post.engagementVersion,
        viewer_reaction: post.reaction, viewer_saved: post.saved, viewer_hidden: post.hidden,
        viewer_is_author: post.isOwner, viewer_muted: post.isMuted,
        is_anonymous: post.is_anonymous, visibility: post.visibility,
        poll_options: post.pollOptions, viewer_vote: post.viewerVote,
        author: { name: post.author, id: post.authorId ?? undefined, profile_url: post.authorProfileUrl ?? null, profile: post.authorHasPublicProfile || (demo && !post.authorId) ? { avatar_path: avatar, role: post.authorRole } : null },
    };
    return <div className="growth-ui pm-member-feed-card-scope"><GrowthPost post={preview} isGuest={false} onReactionChange={onReactionChange}
        onCommentAdded={onCommentAdded} onSavedChange={onSavedChange} onHiddenChange={onHiddenChange}
        onRemoved={onRemoved} onUpdated={onUpdated} onMuteChange={onMuteChange} onVoteChanged={onVoteChanged}/></div>;
}

export function DashboardFeed({ dashboard, progressive = false, formats = [], topics = [] }: { formats?: string[]; topics?: string[]; dashboard: DashboardFeedProps; progressive?: boolean }) {
    const { url } = usePage();
    const communityView = new URLSearchParams(url.split('?')[1] ?? '').get('view') === 'community';
    const filters = dashboard.feedFilters ?? noFilters;
    const filtered = filters.topic !== 'All' || filters.tag !== '' || filters.search !== '';
    const urlFor = (tab: DashboardTab, next: FeedFilterValues = filters) => {
        const params = new URLSearchParams({ tab });
        if (communityView) params.set('view', 'community');
        if (dashboard.isPreview) params.set('demo_plan', dashboard.plan);
        if (tab !== 'private') {
            if (next.topic !== 'All') params.set('topic', next.topic);
            if (next.tag) params.set('tag', next.tag);
            if (next.sort !== 'newest') params.set('sort', next.sort);
            if (next.search) params.set('search', next.search);
        }
        return `/dashboard?${params}`;
    };
    const applyFilters = (next: FeedFilterValues) => router.get(applicationUrl(urlFor(dashboard.feedTab, next)), {}, {
        preserveState: true, preserveScroll: true, replace: true, only: progressive ? ['feed', 'postChecks', 'feedScopeCounts'] : [],
    });
    const initial = useMemo(() => ({
        data: dashboard.posts,
        next_cursor: dashboard.feedPage.next_cursor,
        has_more: dashboard.feedPage.has_more,
        previous_cursor: dashboard.feedPage.previous_cursor,
    }), [dashboard.posts, dashboard.feedPage]);
    const feed = useSlidingFeed(initial, { tab: dashboard.feedTab, topic: filters.topic, tag: filters.tag, sort: filters.sort, search: filters.search, context: 'dashboard', viewerId: dashboard.member.id, bounded: dashboard.boundedFeedEnabled && dashboard.virtualFeedEnabled, estimateHeight: 280 });
    const { counts, updateSaved, updateHidden } = useFeedScopeCounts(dashboard.feedScopeCounts);
    const [newPostsAvailable, setNewPostsAvailable] = useState(false);
    const onCheckCompleted = useCallback(() => {
        if (progressive) setNewPostsAvailable(true);
        else router.reload({ only: ['dashboard'] });
    }, [progressive]);
    const { postChecks, refreshCheckFeed } = usePostCheckFeed(dashboard.postChecks, onCheckCompleted);
    const privateTab = dashboard.feedTab === 'private';
    const moreSentinel = useRef<HTMLDivElement>(null);
    const { hasMore, loading: loadingMore, error: feedError, loadMore } = feed;
    useEffect(() => {
        const node = moreSentinel.current;
        if (!node || !hasMore || loadingMore || feedError || typeof IntersectionObserver === 'undefined') return;
        const observer = new IntersectionObserver(entries => { if (entries.some(entry => entry.isIntersecting)) loadMore(); }, { rootMargin: '700px 0px' });
        observer.observe(node);
        return () => observer.disconnect();
    }, [hasMore, loadingMore, feedError, loadMore, feed.items.length]);
    const blocked = Boolean(postChecks.blocked_until && new Date(postChecks.blocked_until).getTime() > Date.now());
    const restrictionPolicy = postChecks.restriction_policy;
    const ownPending = postChecks.posts.filter(post => privateTab
        ? true
        : !filtered && (dashboard.feedTab === 'all' || dashboard.feedTab === 'mine') && post.status !== 'restricted' && post.status !== 'rejected');
    const visibleChecking = ownPending;
    const visibleCounts = { ...counts, private: postChecks.private_count };
    return <section id="community-feed" className="pm-dash-feed-section" aria-label="Community feed"><div className="pm-dash-feed-sticky-controls">
        <div className="pm-dash-feed-tabs"><FeedScopeTabs active={dashboard.feedTab} counts={visibleCounts} showPrivate hrefFor={urlFor} only={progressive ? ['feed', 'postChecks', 'feedScopeCounts'] : undefined}/></div>
        {dashboard.boundedFeedEnabled && feed.error && <div className="pm-load-more-center" role="status"><span>{feed.error}</span><button type="button" className="pm-btn-load-more" onClick={feed.retry}>{feed.restart ? 'Refresh feed' : 'Retry loading posts'}</button></div>}
        </div>
        {!privateTab && <FeedFilters values={filters} formats={formats} topics={topics} onChange={applyFilters}/>}
        {progressive && newPostsAvailable && <div className="pm-load-more-center"><button type="button" className="pm-btn-load-more" onClick={() => {
            router.reload({ only: ['feed', 'postChecks', 'feedScopeCounts'], onSuccess: () => setNewPostsAvailable(false) });
        }}>Refresh posts</button></div>}
        {(blocked || (privateTab && postChecks.restricted_count > 0)) && <div className="pm-post-check-policy" role="status"><AlertCircle size={22}/><div>
            <strong>{blocked ? 'Your community posting is temporarily restricted' : 'Posting restriction policy'}</strong>
            <p>{restrictionPolicy.threshold} confirmed violations within {restrictionPolicy.window_days} days trigger a {restrictionPolicy.duration_days}-day posting restriction.</p>
            <small>Confirmed violations in the last {restrictionPolicy.window_days} days: {postChecks.violation_count}.</small>
            <small>Posting, commenting and replying are paused while a restriction is active.</small>
            {blocked && <small className="pm-post-check-expiry">Restriction ends {new Date(postChecks.blocked_until!).toLocaleString()}.</small>}
        </div></div>}
        {visibleChecking.length > 0 && <div className="pm-dash-posts">{visibleChecking.map(post => <PostCheckCard key={post.id} post={post}
            owner={dashboard.member} blockedUntil={postChecks.blocked_until} onRefresh={() => { void refreshCheckFeed(); }} />)}</div>}
        {privateTab && <PrivatePostPagination checks={postChecks} href={urlFor('private')}/>}
        {!privateTab && feed.hasPrevious && <div className="pm-load-more-center"><button type="button" className="pm-btn-load-more" disabled={feed.loading || Boolean(feed.error)} onClick={feed.loadPrevious}>Load earlier posts</button></div>}
        {!privateTab && feed.items.length ? <VirtualizedFeed items={feed.items} className="pm-dash-posts"
            estimateHeight={280} onNearEnd={feed.loadMore} onNearStart={feed.hasPrevious ? feed.loadPrevious : undefined}
            topPx={feed.topPx} bottomPx={feed.bottomPx} anchor={feed.anchor} viewport={dashboard.boundedFeedEnabled && dashboard.virtualFeedEnabled ? feed.viewport : undefined} enabled={dashboard.virtualFeedEnabled}
            renderItem={post => <FeedItem post={post} demo={dashboard.isDemo}
                onReactionChange={(reaction, count, counts, version) => feed.updateItem(post.id, current => version != null && current.engagementVersion != null && version < current.engagementVersion ? {} : { reaction, reactions: count, reactionBreakdown: counts, engagementVersion: version ?? current.engagementVersion })}
                onCommentAdded={count => feed.updateItem(post.id, current => ({ comments: count ?? current.comments + 1 }))}
                onSavedChange={saved => {
                    updateSaved(post.saved, saved, Boolean(post.hidden));
                    if (dashboard.feedTab === 'saved' && !saved) {
                        feed.removeItem(post.id);
                        if (counts.saved <= 1) router.visit(applicationUrl(urlFor('all')), { preserveScroll: true });
                    } else feed.updateItem(post.id, { saved });
                }}
                onHiddenChange={hidden => {
                    updateHidden(Boolean(post.hidden), hidden, post.saved);
                    feed.removeItem(post.id);
                    if (dashboard.feedTab === 'hidden' && !hidden && counts.hidden <= 1) router.visit(applicationUrl(urlFor('all')), { preserveScroll: true });
                }}
                onRemoved={() => {
                    if (post.hidden) updateHidden(true, false, post.saved);
                    else if (post.saved) updateSaved(true, false, false);
                    feed.removeItem(post.id);
                }} onUpdated={updated => {
                    if (updated.status && updated.status !== 'published') { feed.removeItem(post.id); void refreshCheckFeed(); }
                    else feed.updateItem(post.id, { body: updated.body, image_path: updated.image_path, ...('title' in updated ? { title: updated.title ?? null, topic: updated.topic ?? post.topic, tags: updated.tags } : {}) });
                }}
                onMuteChange={muted => feed.updateItem(post.id, { isMuted: muted })} onVoteChanged={(choice, options) => feed.updateItem(post.id, { viewerVote: choice, pollOptions: options })} />} />
            : !privateTab && filtered ? <div className="pm-dash-posts"><div className="pm-dash-card pm-dash-empty"><SearchX size={24}/><h3>No posts match your filters</h3><p>Try another topic or post type, or clear the filters.</p><button type="button" className="pm-btn-load-more" onClick={() => applyFilters(noFilters)}>Clear filters</button></div></div>
            : !privateTab && visibleChecking.length === 0 ? <div className="pm-dash-posts"><div className="pm-dash-card pm-dash-empty"><Heart size={24}/><h3>{dashboard.feedTab === 'following' ? 'No posts from your connections yet' : dashboard.feedTab === 'mine' ? 'You have not posted yet' : dashboard.feedTab === 'saved' ? 'No saved posts yet' : dashboard.feedTab === 'hidden' ? 'No hidden posts' : 'No posts yet'}</h3><p>{dashboard.feedTab === 'following' ? 'Follow members or connect with your followers to see their posts.' : dashboard.feedTab === 'mine' ? 'Share something with the community to see it here.' : dashboard.feedTab === 'saved' ? 'Save a post to revisit it here.' : dashboard.feedTab === 'hidden' ? 'Hidden posts can be restored using their post menu.' : 'Share an update or question using the post box above.'}</p></div></div> : privateTab && visibleChecking.length === 0 ? <div className="pm-dash-posts"><div className="pm-dash-card pm-dash-empty"><Heart size={24}/><h3>No private posts</h3><p>Posts awaiting administrator review or restricted from publication will appear here.</p></div></div> : null}
        {!privateTab && (feed.hasMore || feed.loading || feed.error) && <div ref={moreSentinel} className="pm-load-more-center" aria-live="polite">
            {feed.error ? dashboard.boundedFeedEnabled ? null : <><span role="status">{feed.error}</span><button type="button" className="pm-btn-load-more" onClick={feed.retry}>{feed.restart ? "Refresh feed" : "Retry loading posts"}</button></>
                : feed.loading ? <ContentSkeleton fragment="post-more" label="Loading posts" />
                    : <button type="button" className="pm-btn-load-more" onClick={feed.loadMore}>Load more posts</button>}
        </div>}
    </section>;
}
