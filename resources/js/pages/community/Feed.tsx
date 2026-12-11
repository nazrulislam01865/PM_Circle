import { applicationUrl } from '@/lib/application-url';
import { ContentSkeleton } from '@/components/loading/ContentSkeleton';
import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    Briefcase,
    ChevronDown,
    ChevronRight,
    FileText,
    RefreshCw,
    Search,
    Users,
    LayoutGrid, UserRound, UsersRound,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { PostCard, type PostPreview } from '@/components/community/PostCard';
import { VirtualizedFeed } from '@/components/community/VirtualizedFeed';
import { useSlidingFeed, type FeedPage } from '@/hooks/community/useSlidingFeed';
import { JoinCommunityDialog } from '@/components/home/HomeEngagement';
import { GuestDiscussionComposer } from '@/components/community/GuestDiscussionComposer';
import { FeedScopeTabs, type FeedScope, type FeedScopeCounts } from '@/components/community/FeedScopeTabs';
import { useFeedScopeCounts } from '@/hooks/community/useFeedScopeCounts';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { DashboardComposer } from '@/components/dashboard/DashboardComposer';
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
    todayScenario?: {
        id: number;
        slug: string;
        title: string;
        summary: string;
    } | null;
};

export default function Feed({ posts, activeTopic, feedTab, feedScopeCounts, search, todayScenario, virtualFeedEnabled, postChecks, flashStatus }: Props) {
    const { auth, emailVerificationRequired, memberShell } = usePage<{
        memberShell?: DashboardShellData | null;
        emailVerificationRequired?: boolean;
        auth: {
            user: {
                id: number;
                name: string;
                onboarding_step: number;
                email_verified_at: string | null;
            } | null;
        };
    }>().props;

    const isGuest = !auth?.user || auth.user.onboarding_step < 3 || (emailVerificationRequired && !auth.user.email_verified_at);
    const [joinAction, setJoinAction] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState(search ?? '');
    const sidebarRef = useRef<HTMLElement>(null);
    useEffect(() => setSearchTerm(search ?? ''), [search]);

    useEffect(() => {
        const sidebar = sidebarRef.current;
        if (!sidebar) return;

        const updateStickyOffset = () => {
            // Like the member dashboard: tall sidebars remain accessible using
            // the page scroll rather than introducing a second scrollbar.
            const spacing = parseFloat(getComputedStyle(sidebar).getPropertyValue('--space-4')) || 16;
            const headerBottom = isGuest ? 0 : (document.querySelector('.pm-member-compact-header')?.getBoundingClientRect().bottom ?? 0);
            const offset = Math.min(Math.max(0, headerBottom) + spacing, window.innerHeight - sidebar.getBoundingClientRect().height - spacing);
            sidebar.style.setProperty('--pm-community-sidebar-sticky-top', `${Math.round(offset)}px`);
        };

        const observer = new ResizeObserver(updateStickyOffset);
        observer.observe(sidebar);
        window.addEventListener('resize', updateStickyOffset);
        updateStickyOffset();

        return () => {
            observer.disconnect();
            window.removeEventListener('resize', updateStickyOffset);
        };
    }, [isGuest]);
    const feed = useSlidingFeed(posts, { tab: feedTab, topic: activeTopic, search, context: 'community', viewerId: auth?.user?.id ?? 0 });
    const { counts, updateSaved, updateHidden } = useFeedScopeCounts(feedScopeCounts);
    const [newPostsAvailable, setNewPostsAvailable] = useState(false);
    const onCheckCompleted = useCallback(() => setNewPostsAvailable(true), []);
    const initialChecks = !isGuest && postChecks ? postChecks : emptyChecks;
    const { postChecks: checks, refreshCheckFeed } = usePostCheckFeed(initialChecks, onCheckCompleted);
    const privateTab = feedTab === 'private';
    const visibleChecking = checks.posts.filter(post => privateTab
        ? true
        : (feedTab === 'all' || feedTab === 'mine') && activeTopic === 'All' && !search && post.status !== 'restricted' && post.status !== 'rejected');
    const hrefFor = (tab: FeedScope) => `/community?${new URLSearchParams({ tab, ...(tab !== 'private' && activeTopic !== 'All' ? { topic: activeTopic } : {}), ...(tab !== 'private' && search ? { search } : {}) })}`;

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        router.get(
            applicationUrl('/community'),
            { search: searchTerm, topic: activeTopic !== 'All' ? activeTopic : undefined, tab: feedTab },
            { preserveState: true }
        );
    };

    return (
        <PublicLayout siteLayout={isGuest} active="/community" joinLabel="Join free" banner={{title: 'Better projects start with better conversations.', currentLabel: 'Discussions', description: 'Explore real project challenges, practical lessons and ideas from the PM community.'}}>
            <Head title="Discussions · PMwaypoint" />

            <div className={`pm-container pm-page pm-community-discussions-page${isGuest ? '' : ' pm-member-discussions'}`}>
                {isGuest ? <span className="pm-badge-public">Public discussions · Read freely</span> : <>
                    <header className="pm-member-workspace-heading">
                        <h1>Discussions</h1>
                        <p>Explore real project challenges, practical lessons and ideas from the PM community.</p>
                    </header>
                </>}

                {/* Main Two Column Grid */}
                <div className="pm-two-column">
                    <div className="pm-feed-main-col">
                        {!isGuest && <div className="pm-dash-feed-sticky-controls pm-community-sticky-tabs">
                            <div className="pm-dash-feed-tabs">
                                <FeedScopeTabs active={feedTab} counts={{ ...counts, private: checks.private_count }} showPrivate hrefFor={hrefFor} />
                            </div>
                        </div>}
                        {/* Search is for published discussions, not the private moderation list. */}
                        {!privateTab && <div className="pm-feed-toolbar">
                            <form className="pm-feed-search-wrap" role="search" onSubmit={handleSearchSubmit}>
                                <label className="sr-only" htmlFor="pm-community-search">Search discussions or topics</label>
                                <input
                                    id="pm-community-search"
                                    type="search"
                                    className="pm-feed-search-input"
                                    placeholder="Search discussions or topics..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                />
                                <button className="pm-community-search-submit" type="submit" aria-label="Search discussions" title="Search discussions">
                                    <Search size={18} aria-hidden="true" />
                                </button>
                            </form>
                        </div>}

                        {isGuest && <div className="pm-community-feed-tabs">
                            <nav className="pm-feed-scope-tabs pm-workspace-tabs" aria-label="Filter community posts">
                                <Link className="pm-feed-scope-tab pm-workspace-tab active" href={applicationUrl("/community")} aria-current="page"><LayoutGrid aria-hidden="true"/><span>All</span></Link>
                                <Link className="pm-feed-scope-tab pm-workspace-tab" href={applicationUrl("/login")}><UsersRound aria-hidden="true"/><span>Following</span></Link>
                                <Link className="pm-feed-scope-tab pm-workspace-tab" href={applicationUrl("/login")}><UserRound aria-hidden="true"/><span>My posts</span></Link>
                            </nav>
                        </div>}

                        {/* Guests can start a discussion through the same join flow as Home. */}
                        {isGuest && <div className="pm-community-guest-composer">
                            <GuestDiscussionComposer onJoin={setJoinAction}/>
                        </div>}

                        {!isGuest && memberShell && postChecks && (
                            <CommunityComposer key={memberShell.member.id} member={memberShell} postChecks={checks}
                                flashStatus={flashStatus} privateTab={privateTab} />
                        )}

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
                                className="pm-feed-posts-list" enabled={virtualFeedEnabled}
                                renderItem={post => <>
                                    <PostCard post={post} isGuest={isGuest} onJoin={setJoinAction}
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
                                            else feed.updateItem(post.id, { body: updated.body, image_path: updated.image_path });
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

                    {/* Right Sidebar */}
                    <aside ref={sidebarRef} className="pm-sidebar-col pm-community-sticky-sidebar">
                        {/* 1. Practise your judgement card */}
                        <section className="pm-sidebar-card">
                            <div className="pm-sidebar-kicker">PRACTISE YOUR JUDGEMENT</div>
                            <FileText size={40} className="pm-sidebar-doc-icon" />
                            <h3>{todayScenario?.title ?? 'The deadline stays. The scope grows.'}</h3>
                            <p>
                                {todayScenario?.summary ??
                                    'A sponsor adds a must-have feature two weeks before launch. What would you do next?'}
                            </p>
                            <Link
                                href={
                                    applicationUrl(todayScenario
                                        ? `/scenarios/${todayScenario.slug}`
                                        : '/scenarios/a-late-change-a-fixed-deadline')
                                }
                                className="pm-button pm-btn-full"
                            >
                                Read scenario & responses →
                            </Link>
                        </section>

                        {/* 2. Find your next conversation */}
                        <section className="pm-sidebar-card">
                            <h3>Find your next conversation</h3>
                            <p className="pm-community-topic-intro">Explore popular topics from the community.</p>

                            <nav className="pm-topics-nav-list" aria-label="Popular topics">
                                <Link
                                    href={applicationUrl("/community?topic=Questions&search=stakeholder")}
                                    className="pm-topic-nav-item"
                                >
                                    <div className="pm-topic-nav-left">
                                        <Users size={18} />
                                        <span>Stakeholder management</span>
                                    </div>
                                    <ChevronRight size={16} color="var(--muted)" />
                                </Link>

                                <Link
                                    href={applicationUrl("/community?topic=I+learned&search=agile")}
                                    className="pm-topic-nav-item"
                                >
                                    <div className="pm-topic-nav-left">
                                        <RefreshCw size={18} />
                                        <span>Agile & Scrum</span>
                                    </div>
                                    <ChevronRight size={16} color="var(--muted)" />
                                </Link>

                                <Link
                                    href={applicationUrl("/community?topic=From+my+project&search=risk")}
                                    className="pm-topic-nav-item"
                                >
                                    <div className="pm-topic-nav-left">
                                        <AlertTriangle size={18} />
                                        <span>Risk & change</span>
                                    </div>
                                    <ChevronRight size={16} color="var(--muted)" />
                                </Link>

                                <Link
                                    href={applicationUrl("/community?topic=Questions&search=career")}
                                    className="pm-topic-nav-item"
                                >
                                    <div className="pm-topic-nav-left">
                                        <Briefcase size={18} />
                                        <span>Careers in PM</span>
                                    </div>
                                    <ChevronRight size={16} color="var(--muted)" />
                                </Link>
                            </nav>
                        </section>

                        {/* 3. Your experience can help someone */}
                        {isGuest && <section className="pm-cta-guest-card">
                            <h3 className="pm-community-cta-heading">
                                Your experience can help someone.
                            </h3>
                            <p className="pm-community-cta-copy">
                                Ask questions. Share lessons. Learn with project professionals.
                            </p>
                            <Link href={applicationUrl("/register")} className="pm-button pm-btn-full">
                                Join PMwaypoint — free
                            </Link>
                            <span className="pm-cta-guest-login">
                                Already a member? <Link href={applicationUrl("/login")}>Log in</Link>
                            </span>
                        </section>}
                    </aside>
                </div>
            </div>
            <JoinCommunityDialog action={joinAction} onClose={() => setJoinAction(null)} hasAccount={Boolean(auth?.user)} />
        </PublicLayout>
    );
}

/** Reuse the homepage composer and retain the existing posting restriction policy. */
function CommunityComposer({ member, postChecks, flashStatus, privateTab }: {
    member: DashboardShellData;
    postChecks: PostCheckFeedData;
    flashStatus?: string | null;
    privateTab: boolean;
}) {
    const blocked = Boolean(postChecks.blocked_until && new Date(postChecks.blocked_until).getTime() > Date.now());
    const policy = postChecks.restriction_policy;

    return <>
        {flashStatus && <p role="status" className="pm-dashboard-flash">{flashStatus}</p>}
        {!privateTab && <DashboardComposer name={member.member.name} plan={member.plan} demo={member.isDemo}
            blockedUntil={postChecks.blocked_until} returnTo="community" />}
        {(blocked || (privateTab && postChecks.restricted_count > 0)) && <div className="pm-post-check-policy" role="status"><AlertTriangle size={22} aria-hidden="true"/><div>
            <strong>{blocked ? 'Your community posting is temporarily restricted' : 'Posting restriction policy'}</strong>
            <p>{policy.threshold} confirmed violations within {policy.window_days} days trigger a {policy.duration_days}-day posting restriction.</p>
            <small>Confirmed violations in the last {policy.window_days} days: {postChecks.violation_count}.</small>
            <small>Posting, commenting and replying are paused while a restriction is active.</small>
            {blocked && <small>Restriction ends {new Date(postChecks.blocked_until!).toLocaleString()}.</small>}
        </div></div>}
    </>;
}
