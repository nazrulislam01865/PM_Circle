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
import { HomeSlotIcon } from '@/components/home/HomeSlotIcon';
import { HomeAction } from '@/components/home/v2/HomeUi';
import { PublicExploreDialog } from '@/components/pm/PublicExploreDialog';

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
    genericCover?: boolean;
};

function StoryCover({ story, fallbackImage, fallbackAlt, className }: { story: Story; fallbackImage?: string | null; fallbackAlt?: string; className?: string }) {
    const [retry, setRetry] = useState(0);
    const sources = [
        ...(story.cover && !story.genericCover ? [{src: story.cover, alt: story.alt || ''}] : []),
        ...(fallbackImage ? [{src: fallbackImage, alt: fallbackAlt || ''}] : []),
        ...(story.cover && story.genericCover ? [{src: story.cover, alt: ''}] : []),
        {src: '/images/newsletter/minimal.svg', alt: ''},
    ];
    const image = sources[Math.min(retry, sources.length - 1)];
    return <img className={className} loading="lazy" src={applicationUrl(image.src)} alt={image.alt}
        onError={retry < sources.length - 1 ? () => setRetry(retry + 1) : undefined}/>;
}

type Props = {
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
    const showCommunity = visible('community');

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
                                    {content.hero.eyebrow}
                                </span>
                                <h1>
                                    {content.hero.title}{content.hero.accent && <><br /><span>{content.hero.accent}</span></>}
                                </h1>
                                <p>
                                    {content.hero.description}
                                </p>
                                <div className="gr-actions">
                                    <HomeAction
                                        primary
                                        href={
                                            content.hero.primary_url &&
                                            available(content.hero.primary_url)
                                                ? content.hero.primary_url
                                                : '/register'
                                        }
                                    >
                                        {content.hero.primary_url &&
                                        !available(content.hero.primary_url)
                                            ? 'Start growing'
                                            : content.hero.primary ||
                                              'Start growing'}
                                    </HomeAction>
                                    <button
                                        type="button" aria-haspopup="dialog" aria-expanded={explore}
                                        className="gr-outline"
                                        onClick={() => setExplore(true)}
                                    >
                                        {content.hero.secondary}
                                    </button>
                                </div>
                            </div>
                            <div className="gr-visual">
                                <img
                                    src={
                                        content.hero.image
                                            ? applicationUrl(
                                                  content.hero.image,
                                              )
                                            : '/images/home/growth/hero-portrait.webp'
                                    }
                                    alt={content.hero.alt}
                                />
                                {daily && challenge && (
                                    <a
                                        className="gr-float gr-top"
                                        href={applicationUrl(challengeUrl)}
                                    >
                                        <span className="gr-tag">
                                            {content.hero.challenge_badge}
                                        </span>
                                        <h3>{challenge.title}</h3>
                                        <p>{content.hero.challenge_prompt}</p>
                                        <b>{content.hero.challenge_action}</b>
                                    </a>
                                )}
                                {news && lead && (
                                    <a
                                        className="gr-float gr-bottom"
                                        href={storyLink(lead)}
                                    >
                                        <div className="gr-line">
                                            <span className="gr-tag mint">
                                                {content.hero.insight_badge}
                                            </span>
                                            <HomeSlotIcon image={content.hero.insight_icon_image} fallback={Newspaper} size={17} />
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
                                                                <HomeSlotIcon image={content.hero.avatar_placeholder_icon_image} fallback={Users} size={14} />
                                                            </span>
                                                        ))}
                                            </div>
                                            <strong>{content.hero.insight_action}</strong>
                                        </div>
                                    </a>
                                )}
                            </div>
                        </div>
                    </section>
                )}
                {visible('activity') && <div className="gr-stats" aria-label="Today on PMwaypoint">
                    {daily && activity.challenges != null && (
                        <a href={applicationUrl('/daily-challenge')}>
                            <b>{activity.challenges}</b> {content.activity.challenges}
                        </a>
                    )}
                    {news && activity.stories != null && (
                        <a href={applicationUrl('/newsroom')}>
                            <b>{activity.stories}</b> {content.activity.stories}
                        </a>
                    )}
                    {visible('community') && activity.discussions != null && (
                        <a href={applicationUrl('/community')}>
                            <b>{activity.discussions}</b> {content.activity.discussions}
                        </a>
                    )}
                </div>}
                {daily && (
                    <section className="gr-wrap gr-band">
                        <div className="gr-line">
                            <div>
                                <h2>{content.scenario.heading}</h2>
                                <p>{content.scenario.description}</p>
                            </div>
                            <a href={applicationUrl('/daily-challenge')}>{content.scenario.button_label}</a>
                        </div>
                        <div className="gr-two gr-gym">
                            <article>
                                <span className="gr-tag">
                                    {challenge?.today
                                        ? content.scenario.today_badge
                                        : content.scenario.older_badge}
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
                                            : applicationUrl(content.scenario.image || '/images/home/growth/delivery-tradeoff.webp')
                                    }
                                    alt={content.scenario.alt}
                                />
                                <HomeAction href={challengeUrl}>
                                    {challenge?.today
                                        ? content.scenario.today_action
                                        : challenge
                                          ? content.scenario.older_action
                                          : content.scenario.empty_action}
                                </HomeAction>
                            </article>
                            <aside>
                                <div className="gr-line">
                                    <HomeSlotIcon image={content.scenario.aside_icon_image} fallback={Clock} size={20} />
                                    <span className="gr-tag mint">{content.scenario.frequency}</span>
                                </div>
                                <h3>
                                    {challenge?.minutes
                                        ? challenge.minutes + ' min.'
                                        : content.scenario.practice_label}
                                </h3>
                                <h4>{content.scenario.aside_heading}</h4>
                                <p>{content.scenario.aside_description}</p>
                            </aside>
                        </div>
                        <div className="gr-three gr-steps">
                            {content.scenario.steps.map(({title, description: copy, icon_image}, index) => {
                                const Icon = [Zap, Sparkles, TrendingUp][index % 3];
                                return (
                                <div className="gr-box gr-row" key={title}>
                                    <HomeSlotIcon image={icon_image} fallback={Icon} />
                                    <div>
                                        <b>{title}</b>
                                        <small>{copy}</small>
                                    </div>
                                </div>
                            );})}
                        </div>
                    </section>
                )}
                {news && (
                    <section className="gr-band gr-soft">
                        <div className="gr-wrap">
                            <div className="gr-line">
                                <div>
                                    <h2>{content.trends.heading}</h2>
                                    <p>{content.trends.description}</p>
                                </div>
                                {available(content.trends.button_url) && <a href={applicationUrl(content.trends.button_url)}>{content.trends.button_label}</a>}
                            </div>
                            {lead ? (
                                <div className="gr-two pmw-editorial">
                                    <article>
                                        <a href={storyLink(lead)} aria-label={lead.title}>
                                            <StoryCover key={lead.slug + lead.cover + content.trends.image} story={lead} fallbackImage={content.trends.image} fallbackAlt={content.trends.alt} />
                                        </a>
                                        <div className="gr-line">
                                            <span className="gr-tag">
                                                {lead.category ?? content.trends.default_category}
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
                                                            <HomeSlotIcon image={content.trends.story_icons[i % content.trends.story_icons.length]?.icon_image} fallback={Icon} />
                                                        </div>
                                                    )}
                                                    <div>
                                                        <span className="gr-tag">
                                                            {item.category ??
                                                                content.trends.default_category}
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
                                <>{content.trends.image && <img className="gr-news-preview" style={{maxWidth: '100%', height: 'auto'}} loading="lazy" src={applicationUrl(content.trends.image)} alt={content.trends.alt} />}<p>{content.trends.empty_message}</p></>
                            )}
                        </div>
                    </section>
                )}
                {visible('resume') && (
                    <HomeResume content={content.resume} />
                )}
                {visible('ai_features') && <HomeAiPractice content={content.ai_features} />}
                {(visible('courses') || (content.courses.enabled && coursePreviews.length > 0)) && (
                    <HomeCourses
                        courses={visible('courses') ? courses : coursePreviews}
                        content={content.courses}
                    />
                )}
                {showCommunity && (
                    <HomeCommunity
                        posts={posts}
                        content={content}
                        canInteract={canInteract}
                        onJoin={setJoinAction}
                        isDemo={isDemo}
                    />
                )}
                {visible('habits') && <section className="gr-soft gr-band">
                    <div className="gr-wrap">
                        <h2>{content.habits.heading}</h2>
                        <p>{content.habits.description}</p>
                        <div className="gr-three gr-habits">
                            {content.habits.items.map((item, index) => {
                                const Icon = [BookOpen, Target, Users][index % 3];
                                return <div className="gr-box" key={index}><HomeSlotIcon image={item.icon_image} fallback={Icon} /><h3>{item.title}</h3><p>{item.description}</p></div>;
                            })}
                        </div>
                    </div>
                </section>}
                {visible('certification') && (
                    <section className="gr-wrap gr-band">
                        <h2>{content.certification.section_heading}</h2>
                        {visible('certification') && <div className="gr-box gr-exam">
                            <div>
                                {content.certification.simulator_icon_image ? <img src={applicationUrl(content.certification.simulator_icon_image)} alt="" width={48} height={48} style={{objectFit:'contain'}} /> : <span>
                                    <i />
                                    <i />
                                    <i />
                                    <i />
                                </span>}
                            </div>
                            <h3>{content.certification.section_title}</h3>
                            <p>{content.certification.section_description}</p>
                            <HomeAction primary href={content.certification.explore_url}>{content.certification.explore_label}</HomeAction>
                        </div>}
                        {visible('certification') && rewardPromotion && (
                            <details>
                                <summary>{content.certification.offers_label}</summary>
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
                        <h2>{content.join.heading}</h2>
                        <p>
                            {content.join.description}
                        </p>
                        <div className="gr-actions">
                            <HomeAction href={content.join.button_url}>
                                {content.join.button_label}
                            </HomeAction>
                            <HomeAction className="gr-text" href={content.join.secondary_url}>{content.join.secondary}</HomeAction>
                        </div>
                    </section>
                )}
                {explore && <PublicExploreDialog member={Boolean(user && !user.is_admin)} visible={href=>href!=='/newsroom'||newsEnabled} onClose={()=>setExplore(false)}/>}
                <JoinCommunityDialog
                    action={joinAction}
                    onClose={() => setJoinAction(null)}
                    hasAccount={Boolean(user && !user.is_admin)}
                />
            </div>
        </PublicLayout>
    );
}
