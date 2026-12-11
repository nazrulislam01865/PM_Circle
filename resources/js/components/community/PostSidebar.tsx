import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { ChevronRight, MapPin, MessageSquare, ShieldCheck, Users } from 'lucide-react';
import { PostAuthorLink, type ProfileUnavailable } from './PostAuthorLinks';
import { Avatar } from '@/components/pm/Avatar';

type Related = { id: number; title?: string | null; body: string; comments_count: number };
export function PostSidebar({ name, authorHref, unavailable, avatar, role, relatedPosts, demo, loggedIn }: {
    name: string; authorHref?: string; unavailable?: ProfileUnavailable; avatar?: string | null; role?: string | null; relatedPosts: Related[]; demo: boolean; loggedIn: boolean;
}) {
    return <aside className="pm-stack pm-post-sidebar">
        <section className="pm-panel pm-sidebar-detail"><h3>About the author</h3><div className="pm-author-card"><PostAuthorLink href={authorHref} name={name} avatar unavailable={unavailable}><Avatar name={name} src={avatar} size={75}/></PostAuthorLink><div><strong><PostAuthorLink href={authorHref} name={name} unavailable={unavailable}>{name}</PostAuthorLink></strong><p>{role || 'Community member'}{demo && name === 'Nadia Rahman' ? ' · PMP®' : ''}</p>{demo && <p className="pm-author-location"><MapPin size={15}/>Dhaka, Bangladesh</p>}</div></div><div className="pm-sidebar-divider"/><p>{unavailable === 'anonymous' ? 'This discussion was published anonymously.' : authorHref ? 'View public member information.' : 'Public profile unavailable.'}</p><Link href={applicationUrl(authorHref ?? (loggedIn ? '/members' : '/register'))} className="pm-button pm-block">{authorHref ? 'View profile' : loggedIn ? 'View member directory' : 'Join to follow'}</Link></section>
        <section className="pm-panel pm-sidebar-detail"><h3>Keep the conversation useful</h3>{[
            { icon: MessageSquare, title: 'Share real experience', desc: "Practical insights, lessons and what worked (or didn't)." },
            { icon: Users, title: 'Respect different views', desc: 'Be constructive and keep it professional.' },
            { icon: ShieldCheck, title: 'Protect confidential details', desc: 'Avoid sharing sensitive client, company or personal information.' },
        ].map(rule => <div className="pm-guideline" key={rule.title}><div className="pm-guideline-icon"><rule.icon size={24}/></div><div><strong>{rule.title}</strong><p>{rule.desc}</p></div></div>)}</section>
        <section className="pm-panel pm-sidebar-detail"><h3>More from the community</h3>{relatedPosts.map((post) => <Link className="pm-related-post" key={post.id} href={applicationUrl(`/posts/${post.id}`)}><span>{post.title || post.body.slice(0, 85)}<small><MessageSquare size={15}/>{post.comments_count} comments</small></span><ChevronRight size={18}/></Link>)}
            {!relatedPosts.length && <p>New discussions will appear here.</p>}
        </section>
    </aside>;
}
