import { usePageVisibility } from '@/components/availability/pageVisibility';
import { Head, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { JoinCommunityDialog } from '@/components/home/HomeEngagement';
import { HomeCertification } from '@/components/home/v2/HomeLearning';
import {
    HomeCourses,
    type HomeCoursePreview,
    HomeResume,
    HomeAiPractice,
} from '@/components/home/v2/HomePractice';
import { HomeCommunity } from '@/components/home/v2/HomeCommunity';
import { HomeEvents } from '@/components/home/v2/HomeEvents';
import { applicationUrl } from '@/lib/application-url';
import { Avatar } from '@/components/pm/Avatar';
import { HomeAction } from '@/components/home/v2/HomeUi';
import {
    Dialog,
    DialogContent,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import {
    Newspaper,
    Users,
    Clock,
    TrendingUp,
    Sparkles,
    Zap,
    BookOpen,
    Target,
    MessageSquare,
    Bookmark,
} from 'lucide-react';
import type { HomePost } from '@/components/home/HomePostPreview';
import type { HomeMember } from '@/types/home';
import type { HomepagePresentation } from '@/types/homepage-presentation';
import type { DemoCourseData } from '@/types/learning';
import type { EventPreview } from '@/components/events/eventTypes';
import type { RewardPromotionData } from '@/types/reward';

type Story = {
    summary: string | null;
    minutes: number | null;
    slug: string;
    title: string;
    category: string | null;
    date: string;
    cover: string | null;
    alt: string | null;
};

function StoryCover({ story, className }: { story: Story; className?: string }) {
    const [failed, setFailed] = useState(false);
    const fallback = failed || !story.cover;

    return (
        <img
            className={className}
            loading="lazy"
            src={applicationUrl(fallback ? '/images/newsletter/minimal.svg' : story.cover!)}
            alt={fallback ? '' : story.alt ?? ''}
            onError={fallback ? undefined : () => setFailed(true)}
        />
    );
}

type Props = {
    heroOverrides: Partial<HomepagePresentation['hero']['slides'][number]>;
    joinOverrides: Partial<HomepagePresentation['join']>;
    activity: {
        challenges: number | null;
        stories: number | null;
        discussions: number | null;
    };
    challenge: {
        date: string;
        slug: string;
        title: string;
        summary: string | null;
        minutes: number | null;
        today: boolean;
        cover: string | null;
    } | null;
    stories: Story[];
    newsEnabled: boolean;
    content: HomepagePresentation;
    isDemo?: boolean;
    rewardPromotion: RewardPromotionData | null;
    posts: HomePost[];
    members: HomeMember[];
    courses?: DemoCourseData[];
    coursePreviews?: HomeCoursePreview[];
    courseCardButton?: string | null;
    events?: EventPreview[];
};

type User = {
    onboarding_step: number;
    email_verified_at: string | null;
    is_admin?: boolean;
};

/** Homepage V2 only. Admin sections, public data, auth checks and shared footer remain centralized. */
export default function Home({
    heroOverrides,
    joinOverrides,
    activity,
    challenge,
    stories,
    newsEnabled,
    content,
    posts,
    members,
    rewardPromotion,
    courses = [],
    coursePreviews = [],

    events = [],
    isDemo = false,
}: Props) {
    const { auth, emailVerificationRequired } = usePage<{
        auth: { user: User | null };
        emailVerificationRequired?: boolean;
    }>().props;
    const [joinAction, setJoinAction] = useState<string | null>(null);
    const user = auth?.user;
    const canInteract = Boolean(
        user &&
        !user.is_admin &&
        user.onboarding_step >= 3 &&
        (!emailVerificationRequired || user.email_verified_at),
    );
    const { available } = usePageVisibility();
    const destinations: Partial<Record<keyof HomepagePresentation, string>> = {
        scenario: '/daily-challenge',
        courses: '/learning',
        community: '/community',
        members: '/members',
        resume: '/ai-resume-assistant',
        trends: '/newsroom',
        events: '/events',
        certification: '/simulators',
        ai_features: '/explore-ai',
    };
    const visible = (section: keyof HomepagePresentation) =>
        content[section].enabled &&
        (!destinations[section] || available(destinations[section]!));
    const showCommunity = ['community', 'members', 'skills'].some((section) =>
        visible(section as keyof HomepagePresentation),
    );

    const [explore, setExplore] = useState(false);
    const daily = visible('scenario');
    const news = visible('trends') && newsEnabled;
    const lead = stories[0];
    const storyLink = (item: Story) => applicationUrl('/newsroom/' + item.slug);
    const challengeUrl =
        content.scenario.read_url && available(content.scenario.read_url)
            ? content.scenario.read_url
            : challenge
              ? '/scenarios/' + challenge.slug
              : '/daily-challenge';
    const actions = [
        ...(news ? [{ href: '/newsroom', label: 'News & Insights' }] : []),
        ...(daily
            ? [{ href: '/daily-challenge', label: 'Daily Challenge' }]
            : []),
        ...(visible('community')
            ? [{ href: '/community', label: 'Community' }]
            : []),
        { href: '/learning', label: 'Courses' },
        { href: '/dashboard', label: 'My Growth' },
        { href: '/ai-resume-assistant', label: 'AI Resume Builder' },
        { href: '/interview-preparation', label: 'AI Interview Prep' },
        { href: '/explore-ai', label: 'AI at PMwaypoint' },
        { href: '/pricing', label: 'Compare plans' },
        ...(visible('quick_links') ? content.quick_links.items : []),
    ].filter(
        (a, i, items) =>
            available(a.href) &&
            items.findIndex((b) => b.href === a.href) === i,
    );
    return (
        <PublicLayout
            siteLayout
            homePrototype
            homeOfferLabel={rewardPromotion?.discountLabel}
        >
            <Head title="Get better. Every day. | PMwaypoint" />
            <div className="pm-home-v2 growth">
                {visible('hero') && (
                    <section className="gr-hero gr-soft">
                        <div className="gr-wrap gr-two">
                            <div>
                                <span className="gr-tag">
                                    {heroOverrides.eyebrow ||
                                        'Your daily professional growth space'}
                                </span>
                                <h1>
                                    {heroOverrides.title || (
                                        <>
                                            Get better.
                                            <br />
                                            <span>Every day.</span>
                                        </>
                                    )}
                                </h1>
                                <p>
                                    {heroOverrides.description ||
                                        'Think, learn and connect. Small daily steps to build your confidence, improve your skills and prepare for what comes next.'}
                                </p>
                                <div className="gr-actions">
                                    <HomeAction
                                        primary
                                        href={
                                            heroOverrides.primary_url &&
                                            available(heroOverrides.primary_url)
                                                ? heroOverrides.primary_url
                                                : '/register'
                                        }
                                    >
                                        {heroOverrides.primary_url &&
                                        !available(heroOverrides.primary_url)
                                            ? 'Start growing'
                                            : heroOverrides.primary ||
                                              'Start growing'}
                                    </HomeAction>
                                    <button
                                        className="gr-outline"
                                        onClick={() => setExplore(true)}
                                    >
                                        Explore platform
                                    </button>
                                </div>
                            </div>
                            <div className="gr-visual">
                                <img
                                    src={
                                        heroOverrides.image
                                            ? applicationUrl(
                                                  heroOverrides.image,
                                              )
                                            : '/images/home/growth/hero-portrait.webp'
                                    }
                                    alt=""
                                />
                                {daily && challenge && (
                                    <a
                                        className="gr-float gr-top"
                                        href={applicationUrl(challengeUrl)}
                                    >
                                        <span className="gr-tag">
                                            Daily Challenge
                                        </span>
                                        <h3>{challenge.title}</h3>
                                        <p>What would you do?</p>
                                        <b>Take the challenge</b>
                                    </a>
                                )}
                                {news && lead && (
                                    <a
                                        className="gr-float gr-bottom"
                                        href={storyLink(lead)}
                                    >
                                        <div className="gr-line">
                                            <span className="gr-tag mint">
                                                Latest insight
                                            </span>
                                            <Newspaper size={17} />
                                        </div>
                                        <b>{lead.title}</b>
                                        <p>
                                            {lead.minutes
                                                ? lead.minutes + ' min read · '
                                                : ''}
                                            {lead.category}
                                        </p>
                                        <div className="gr-line">
                                            <div className="gr-avatars">
                                                {visible('members') &&
                                                    members
                                                        .slice(0, 3)
                                                        .map((m) => (
                                                            <Avatar
                                                                key={m.id}
                                                                disableDemoFallback
                                                                name={m.name}
                                                                src={
                                                                    m.profile
                                                                        ?.avatar_path
                                                                }
                                                                size={28}
                                                            />
                                                        ))}
                                                {visible('members') &&
                                                    [0, 1, 2]
                                                        .slice(members.length)
                                                        .map((i) => (
                                                            <span
                                                                key={i}
                                                                aria-hidden
                                                            >
                                                                <Users
                                                                    size={14}
                                                                />
                                                            </span>
                                                        ))}
                                            </div>
                                            <strong>Read</strong>
                                        </div>
                                    </a>
                                )}
                            </div>
                        </div>
                    </section>
                )}
                <div className="gr-stats" aria-label="Today on PMwaypoint">
                    {daily && activity.challenges != null && (
                        <a href={applicationUrl('/daily-challenge')}>
                            <b>{activity.challenges}</b> Daily challenges
                        </a>
                    )}
                    {news && activity.stories != null && (
                        <a href={applicationUrl('/newsroom')}>
                            <b>{activity.stories}</b> News &amp; insights
                        </a>
                    )}
                    {visible('community') && activity.discussions != null && (
                        <a href={applicationUrl('/community')}>
                            <b>{activity.discussions}</b> Community
                            conversations
                        </a>
                    )}
                </div>
                {daily && (
                    <section className="gr-wrap gr-band">
                        <div className="gr-line">
                            <div>
                                <h2>Your daily brain gym</h2>
                                <p>
                                    A little practice makes a real difference.
                                </p>
                            </div>
                            <a href={applicationUrl('/daily-challenge')}>
                                All challenges
                            </a>
                        </div>
                        <div className="gr-two gr-gym">
                            <article>
                                <span className="gr-tag">
                                    {challenge?.today
                                        ? 'Today’s challenge'
                                        : 'Daily Challenge'}
                                    {challenge && ' · ' + challenge.date}
                                </span>
                                <h2>
                                    {challenge?.title ??
                                        content.scenario.empty_message}
                                </h2>
                                <p>{challenge?.summary}</p>
                                <img
                                    src={
                                        challenge?.cover
                                            ? applicationUrl(challenge.cover)
                                            : '/images/home/growth/delivery-tradeoff.webp'
                                    }
                                    alt="Colleagues considering a delivery decision"
                                />
                                <HomeAction href={challengeUrl}>
                                    {challenge?.today
                                        ? 'Take today’s challenge'
                                        : challenge
                                          ? 'Take the challenge'
                                          : 'Browse challenges'}
                                </HomeAction>
                            </article>
                            <aside>
                                <div className="gr-line">
                                    <Clock size={20} />
                                    <span className="gr-tag mint">
                                        Every day
                                    </span>
                                </div>
                                <h3>
                                    {challenge?.minutes
                                        ? challenge.minutes + ' min.'
                                        : 'Daily practice'}
                                </h3>
                                <h4>One real situation.</h4>
                                <p>
                                    Think it through, write your response and
                                    get AI-assisted feedback when available.
                                </p>
                            </aside>
                        </div>
                        <div className="gr-three gr-steps">
                            {(
                                [
                                    [
                                        Zap,
                                        'Think & respond',
                                        'Practice with a real scenario.',
                                    ],
                                    [
                                        Sparkles,
                                        'Get AI feedback',
                                        'See what you did well.',
                                    ],
                                    [
                                        TrendingUp,
                                        'Keep improving',
                                        'Know what to work on next.',
                                    ],
                                ] as const
                            ).map(([Icon, title, copy]) => (
                                <div className="gr-box gr-row" key={title}>
                                    <Icon />
                                    <div>
                                        <b>{title}</b>
                                        <small>{copy}</small>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}
                {news && (
                    <section className="gr-band gr-soft">
                        <div className="gr-wrap">
                            <div className="gr-line">
                                <div>
                                    <h2>News &amp; Insights</h2>
                                    <p>Stay curious. Stay ahead.</p>
                                </div>
                                <a href={applicationUrl('/newsroom')}>
                                    Explore all
                                </a>
                            </div>
                            {lead ? (
                                <div className="gr-two pmw-editorial">
                                    <article>
                                        <a href={storyLink(lead)} aria-label={lead.title}>
                                            <StoryCover key={lead.cover} story={lead} />
                                        </a>
                                        <div className="gr-line">
                                            <span className="gr-tag">
                                                {lead.category ?? 'Insights'}
                                            </span>
                                            {!user?.is_admin && (
                                                <button
                                                    aria-label="Save article"
                                                    onClick={() =>
                                                        setJoinAction(
                                                            'save this article',
                                                        )
                                                    }
                                                >
                                                    <Bookmark size={19} />
                                                </button>
                                            )}
                                        </div>
                                        <a href={storyLink(lead)}>
                                            <h3>{lead.title}</h3>
                                        </a>
                                        <p>{lead.summary}</p>
                                        <small>
                                            {lead.date}
                                            {lead.minutes
                                                ? ' · ' +
                                                  lead.minutes +
                                                  ' min read'
                                                : ''}
                                        </small>
                                    </article>
                                    <div>
                                        {stories.slice(1).map((item, i) => {
                                            const Icon = [
                                                Users,
                                                TrendingUp,
                                                MessageSquare,
                                            ][i];
                                            return (
                                                <a
                                                    key={item.slug}
                                                    className="gr-story"
                                                    href={storyLink(item)}
                                                >
                                                    {item.cover ? (
                                                        <StoryCover
                                                            key={item.cover}
                                                            className="gr-story-cover"
                                                            story={item}
                                                        />
                                                    ) : (
                                                        <div className="gr-art">
                                                            <Icon />
                                                        </div>
                                                    )}
                                                    <div>
                                                        <span className="gr-tag">
                                                            {item.category ??
                                                                'Insights'}
                                                        </span>
                                                        <b>{item.title}</b>
                                                        <small>
                                                            {item.date}
                                                            {item.minutes
                                                                ? ' · ' +
                                                                  item.minutes +
                                                                  ' min read'
                                                                : ''}
                                                        </small>
                                                    </div>
                                                </a>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <p>No published stories yet.</p>
                            )}
                        </div>
                    </section>
                )}
                {visible('resume') && (
                    <HomeResume href={content.resume.button_url} />
                )}
                {visible('ai_features') && <HomeAiPractice />}
                {(visible('courses') || (content.courses.enabled && coursePreviews.length > 0)) && (
                    <HomeCourses
                        courses={visible('courses') ? courses : coursePreviews}
                        empty={content.courses.empty_message}
                    />
                )}
                {showCommunity && (
                    <HomeCommunity
                        posts={posts.slice(0, 2)}
                        members={members}
                        content={content}
                        canInteract={canInteract}
                        onJoin={setJoinAction}
                        isDemo={isDemo}
                        visibility={{
                            community: visible('community'),
                            members: visible('members'),
                            skills: visible('skills'),
                        }}
                    />
                )}
                <section className="gr-soft gr-band">
                    <div className="gr-wrap">
                        <h2>The everyday habit</h2>
                        <p>Find a few minutes for yourself.</p>
                        <div className="gr-three gr-habits">
                            <div className="gr-box">
                                <BookOpen />
                                <h3>Read something new</h3>
                                <p>A fresh perspective each day.</p>
                            </div>
                            <div className="gr-box">
                                <Target />
                                <h3>Think through a challenge</h3>
                                <p>Build judgment with practice.</p>
                            </div>
                            <div className="gr-box">
                                <Users />
                                <h3>Learn from others</h3>
                                <p>Share an idea or ask a question.</p>
                            </div>
                        </div>
                    </div>
                </section>
                {visible('certification') && (
                    <section className="gr-wrap gr-band">
                        <h2>More ways to grow</h2>
                        <div className="gr-box gr-exam">
                            <div>
                                <span>
                                    <i />
                                    <i />
                                    <i />
                                    <i />
                                </span>
                            </div>
                            <h3>Exam Simulator</h3>
                            <p>
                                Prepare with realistic practice and clear
                                feedback.
                            </p>
                            <HomeAction primary href="/simulators">
                                Explore simulators
                            </HomeAction>
                        </div>
                        {rewardPromotion && (
                            <details>
                                <summary>Simulator offers</summary>
                                <HomeCertification
                                    content={content.certification}
                                    promotion={rewardPromotion}
                                />
                            </details>
                        )}
                    </section>
                )}
                {visible('events') && (
                    <details className="gr-wrap">
                        <summary>{content.events.heading}</summary>
                        <HomeEvents content={content.events} events={events} />
                    </details>
                )}
                {visible('join') && (
                    <section className="gr-wrap gr-join">
                        <h2>{joinOverrides.heading || 'Make today count.'}</h2>
                        <p>
                            {joinOverrides.description ||
                                'One small step toward the professional you want to become.'}
                        </p>
                        <div className="gr-actions">
                            <HomeAction href={content.join.button_url}>
                                {joinOverrides.button_label ||
                                    'Join PMwaypoint'}
                            </HomeAction>
                            <HomeAction className="gr-text" href="/pricing">
                                Compare plans
                            </HomeAction>
                        </div>
                    </section>
                )}
                <Dialog open={explore} onOpenChange={setExplore}>
                    <DialogContent>
                        <DialogTitle>Explore PMwaypoint</DialogTitle>
                        <DialogDescription>
                            Choose where to start.
                        </DialogDescription>
                        <div className="gr-menu">
                            {actions.map((a) => (
                                <a key={a.href} href={applicationUrl(a.href)}>
                                    {a.label}
                                </a>
                            ))}
                        </div>
                    </DialogContent>
                </Dialog>
                <JoinCommunityDialog
                    action={joinAction}
                    onClose={() => setJoinAction(null)}
                    hasAccount={Boolean(user && !user.is_admin)}
                />
            </div>
        </PublicLayout>
    );
}
