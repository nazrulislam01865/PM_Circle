import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { Link } from '@inertiajs/react';
import { GuestDiscussionComposer } from '@/components/community/GuestDiscussionComposer';
import { Avatar } from '@/components/pm/Avatar';
import { PostCardV2 } from '@/components/community/PostCardV2';
import type { RequestToJoin } from '@/components/home/HomeEngagement';
import type { HomePost } from '@/components/home/HomePostPreview';
import type { HomeMember } from '@/types/home';
import type { HomepagePresentation } from '@/types/homepage-presentation';
import { HomeSectionTitle } from './HomeUi';

const samplePosts: HomePost[] = [
    { id: -1, title: 'How do you handle a last-minute scope request?', body: 'Our sponsor asked for an extra report two days before launch. What would you ask before deciding whether to take it on?', topic: 'Questions', likes_count: 8, comments_count: 0, published_at: null, author: { name: 'Nadia Rahman', profile: { role: 'Project Coordinator' } } },
    { id: -2, title: 'What makes a retrospective worth attending?', body: 'One change helped our team: we started each retro by checking whether the last action item actually happened.', topic: 'Discussion', likes_count: 5, comments_count: 0, published_at: null, author: { name: 'Tanvir Hasan', profile: { role: 'Scrum Master' } } },
];

function CommunitySidebar({ members, content, skills, isDemo }: {
    members: HomeMember[]; content?: HomepagePresentation['members']; skills?: HomepagePresentation['skills']; isDemo: boolean;
}) {
    const { available } = usePageVisibility();
    const people = members.length ? members : isDemo ? [
        { id: 0, name: 'Ayesha Farin', profile: { role: 'Project Coordinator', avatar_path: null } },
        { id: 0, name: 'Rafi Hasan', profile: { role: 'Business Analyst', avatar_path: null } },
    ] : [];
    const icons = {practice:'✓',scrum:'◌',learn:'▤'};
    const styles = {practice:0,scrum:1,learn:2};
    return <aside className="pm-v2-community-sidebar" aria-label="Community resources">
        {content && <section className="pm-v2-aside-box"><h3>{content.heading}</h3><p>{content.description}</p>
            {people.map((person, i) => <div className="pm-v2-member" key={`${person.name}-${i}`}>
                <Avatar name={person.name} src={person.profile?.avatar_path} size={33}/><div><strong>{person.name}</strong><small>{person.profile?.role || 'Community member'}</small></div>
            </div>)}
            {!people.length && <p>{content.empty_message}</p>}
            {isDemo && !members.length && <small className="sr-only">Example member profiles</small>}
            <Link href={applicationUrl(content.button_url)} className="pm-v2-text-link">{content.button_label} ›</Link></section>}
        {skills && <section className="pm-v2-aside-box"><h3>{skills.heading}</h3>
            {skills.items.filter(skill => available(skill.href)).map((skill,i) => <Link href={applicationUrl(skill.href)} className="pm-v2-skill" key={i}>
                <span className={`pm-v2-skill-icon pm-v2-skill-icon-${styles[skill.icon]}`}>{skill.image ? <img src={applicationUrl(skill.image)} alt="" loading="lazy" decoding="async"/> : icons[skill.icon]}</span>{skill.title}<span aria-hidden="true">›</span>
            </Link>)}
        </section>}
    </aside>;
}

export function HomeCommunity({ posts, members, content, canInteract, onJoin, visibility, isDemo }: {
    posts: HomePost[]; members: HomeMember[]; content: HomepagePresentation; isDemo: boolean;
    canInteract: boolean; onJoin: RequestToJoin;
    visibility: { community: boolean; members: boolean; skills: boolean };
}) {
    const showMain = visibility.community;
    const showSide = visibility.members || visibility.skills;
    if (!showMain && !showSide) return null;
    return <section className="pm-v2-community-section" id="pm-v2-community" aria-labelledby={content.community_intro.enabled ? "pm-v2-community-title" : undefined} aria-label={!content.community_intro.enabled ? content.community_intro.heading : undefined}><div className="pm-v2-container">
        {content.community_intro.enabled && <HomeSectionTitle id="pm-v2-community-title" title={content.community_intro.heading} description={content.community_intro.description}/>}
        <div className={`pm-v2-community-columns${!showMain || !showSide ? ' pm-v2-community-one-column' : ''}`}>
            {showMain && <div className="pm-v2-community-feed">
                <div className="pm-v2-subsection-line">{content.community.heading}</div>
                {visibility.community && <GuestDiscussionComposer onJoin={onJoin} label={content.community.compose_label}/>}
                {visibility.community && <div className="pm-v2-community-posts">
                    {(posts.length ? posts : isDemo ? samplePosts.slice(0, content.community.limit) : []).map(post => <PostCardV2 key={post.id} post={post} sample={!posts.length}
                        canInteract={canInteract} onJoin={onJoin}/>) }
                    {!posts.length && !isDemo && <p>{content.community.empty_message}</p>}
                    {!posts.length && isDemo && <p className="sr-only">Example discussions · <Link href={applicationUrl("/community")}>Browse published posts</Link></p>}
                </div>}
            </div>}
            {showSide && <CommunitySidebar members={visibility.members ? members : []}
                content={visibility.members ? content.members : undefined} skills={visibility.skills ? content.skills : undefined} isDemo={isDemo}/>}
        </div>
    </div></section>;
}
