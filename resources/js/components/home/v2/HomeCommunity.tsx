import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { Link } from '@inertiajs/react';
import { PostCardV2 } from '@/components/community/PostCardV2';
import type { RequestToJoin } from '@/components/home/HomeEngagement';
import type { HomePost } from '@/components/home/HomePostPreview';
import type { HomepagePresentation } from '@/types/homepage-presentation';


const samplePosts: HomePost[] = [
    { id: -1, title: 'How do you handle a last-minute scope request?', body: 'Our sponsor asked for an extra report two days before launch. What would you ask before deciding whether to take it on?', topic: 'Questions', likes_count: 8, comments_count: 0, published_at: null, author: { name: 'Nadia Rahman', profile: { role: 'Project Coordinator' } } },
    { id: -2, title: 'What makes a retrospective worth attending?', body: 'One change helped our team: we started each retro by checking whether the last action item actually happened.', topic: 'Discussion', likes_count: 5, comments_count: 0, published_at: null, author: { name: 'Tanvir Hasan', profile: { role: 'Scrum Master' } } },
];

export function HomeCommunity({ posts, content, canInteract, onJoin, isDemo }: {
    posts: HomePost[]; content: HomepagePresentation; isDemo: boolean;
    canInteract: boolean; onJoin: RequestToJoin;
}) {
    const { available } = usePageVisibility();
    return <section className="gr-wrap gr-band" id="pm-v2-community">
        {content.community_intro.enabled && <div className="gr-line"><div><h2>{content.community_intro.heading}</h2><p>{content.community_intro.description}</p></div>
        {available(content.community_intro.button_url) && <Link href={applicationUrl(content.community_intro.button_url)}>{content.community_intro.button_label}</Link>}</div>}
            <img className="gr-people" loading="lazy" src={applicationUrl(content.community.image || '/images/home/growth/grow-together-notes.webp')} alt={content.community.alt}/>
            <div className="gr-two gr-posts">
                {(posts.length ? posts : isDemo ? samplePosts.slice(0, content.community.limit) : []).map(post => <PostCardV2 key={post.id} post={post} sample={!posts.length} canInteract={canInteract} onJoin={onJoin}/>)}
                {!posts.length && <p>{isDemo?'Example discussions':content.community.empty_message}</p>}
            </div>

    </section>;
}
