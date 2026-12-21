import { Link, usePage } from '@inertiajs/react';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { Avatar } from '@/components/pm/Avatar';
import type { PostPreview } from '../PostCard';
import { postAuthorHref } from '../PostAuthorLinks';
import { GrowthFollow } from './GrowthPost';
import type { RequestToJoin } from '@/components/home/HomeEngagement';
import { applicationUrl as url } from '@/lib/application-url';
import type { DashboardShellData } from '@/types/dashboard';
type Scenario={slug:string;title:string;summary:string};
type Story={slug:string;title:string};
export function GrowthRelated({scenario,story}: {scenario?:Scenario|null;story?:Story|null}){
    const {available}=usePageVisibility();
    const {growthNewsroomEnabled}=usePage<{growthNewsroomEnabled?:boolean}>().props;
    return <>{available('/daily-challenge')&&<section className="card"><h3>Today’s challenge</h3><p>{scenario?.title??'Explore the challenge library.'}</p><Link className="link" href={url(scenario?'/scenarios/'+encodeURIComponent(scenario.slug):'/daily-challenge')}>{scenario?'Take the challenge':'View challenges'}</Link></section>}
    {growthNewsroomEnabled!==false&&story!==undefined&&available('/newsroom')&&<section className="card"><h3>News &amp; Insights</h3><p>{story?.title??'Explore the latest published stories.'}</p><Link className="link" href={url(story?'/newsroom/'+encodeURIComponent(story.slug):'/newsroom')}>{story?'Read insight':'View stories'}</Link></section>}</>;
}
export function GrowthAside({posts,member,topics,choose,scenario,story,onJoin}:{posts:PostPreview[];member?:DashboardShellData|null;topics:string[];choose:(topic:string)=>void;scenario?:Scenario|null;story?:Story|null;onJoin:RequestToJoin}){
    const {available}=usePageVisibility();
    const focus=posts.find(p=>!p.viewer_hidden);
    const seen=new Set<number>();
    const people=posts.filter(p=>{const id=p.author.id;if(!id||id===member?.member.id||seen.has(id)||p.viewer_hidden||!postAuthorHref(p))return false;seen.add(id);return true;}).slice(0,3);
    return <aside className="sidebar stack">{member?<section className="card"><div className="row"><Avatar name={member.member.name} src={member.member.avatar_path} disableDemoFallback/><div><strong>{member.member.name}</strong><p className="small">{member.member.role}</p></div></div><div className="line"/><Link className="link" href={url('/members/'+member.member.id)}>View profile</Link> · <Link className="link" href={url('/dashboard')}>My Growth</Link></section>:
    <section className="card"><h3>Join the community</h3><p>Connect and learn with others.</p><Link className="btn" href={url('/register')}>Join free</Link></section>}
    <section className="card"><h3>Conversation in focus</h3>{focus?<><Link href={url('/posts/'+focus.id)}><b>{focus.title||focus.body.slice(0,100)}</b></Link><p className="small">Share your experience.</p></>:<p>No public conversation to feature yet.</p>}</section>
    <section className="card"><h3>Popular topics</h3><div className="chiprow">{topics.map(t=><button key={t} className="tag" onClick={()=>choose(t)}>{t}</button>)}</div></section>
    {available('/members')&&<section className="card"><h3>People to follow</h3>{people.map(p=><div className="between gc-person" key={p.author.id}><Link className="row" href={url(postAuthorHref(p)!)}><Avatar name={p.author.name} src={p.author.profile?.avatar_path} disableDemoFallback/><div><b className="small">{p.author.name}</b><p className="small">{p.author.profile?.role}</p></div></Link><GrowthFollow post={p} canInteract={Boolean(member)} onJoin={onJoin}/></div>)}{!people.length&&<Link className="link" href={url('/members')}>Explore the member directory</Link>}</section>}
    <GrowthRelated scenario={scenario} story={story}/></aside>;
}
