import type communityPublic from '@/data/community-public.json';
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
export function GrowthRelated({content,scenario,story}: {content:typeof communityPublic.related;scenario?:Scenario|null;story?:Story|null}){
    const {available}=usePageVisibility();
    const {growthNewsroomEnabled}=usePage<{growthNewsroomEnabled?:boolean}>().props;
    return <>{available('/daily-challenge')&&<section className="card"><h3>{content.challengeTitle}</h3><p>{scenario?.title??content.challengeEmptyText}</p><Link className="link" href={url(scenario?'/scenarios/'+encodeURIComponent(scenario.slug):'/daily-challenge')}>{scenario?content.challengeLabel:content.libraryLabel}</Link></section>}
    {growthNewsroomEnabled!==false&&story!==undefined&&available('/newsroom')&&<section className="card"><h3>{content.newsTitle}</h3><p>{story?.title??content.newsEmptyText}</p><Link className="link" href={url(story?'/newsroom/'+encodeURIComponent(story.slug):'/newsroom')}>{story?content.articleLabel:content.newsLabel}</Link></section>}</>;
}
export function GrowthAside({content,posts,member,topics,choose,scenario,story,onJoin}:{content:Pick<typeof communityPublic, 'sidebar' | 'related'>;posts:PostPreview[];member?:DashboardShellData|null;topics:string[];choose:(topic:string)=>void;scenario?:Scenario|null;story?:Story|null;onJoin:RequestToJoin}){
    const {available}=usePageVisibility();
    const focus=posts.find(p=>!p.viewer_hidden);
    const seen=new Set<number>();
    const people=posts.filter(p=>{const id=p.author.id;if(!id||id===member?.member.id||seen.has(id)||p.viewer_hidden||!postAuthorHref(p))return false;seen.add(id);return true;}).slice(0,3);
    return <aside className="sidebar stack">{member?<section className="card"><div className="row"><Avatar name={member.member.name} src={member.member.avatar_path} disableDemoFallback/><div><strong>{member.member.name}</strong><p className="small">{member.member.role}</p></div></div><div className="line"/><Link className="link" href={url('/members/'+member.member.id)}>{content.sidebar.profileLabel}</Link> · <Link className="link" href={url('/dashboard')}>{content.sidebar.growthLabel}</Link></section>:
    <section className="card"><h3>{content.sidebar.joinTitle}</h3><p>{content.sidebar.joinDescription}</p><Link className="btn" href={url('/register')}>{content.sidebar.joinLabel}</Link></section>}
    <section className="card"><h3>{content.sidebar.focusTitle}</h3>{focus?<><Link href={url('/posts/'+focus.id)}><b>{focus.title||focus.body.slice(0,100)}</b></Link><p className="small">{content.sidebar.focusDescription}</p></>:<p>{content.sidebar.focusEmptyText}</p>}</section>
    <section className="card"><h3>{content.sidebar.topicsTitle}</h3><div className="chiprow">{topics.map(t=><button key={t} className="tag" onClick={()=>choose(t)}>{t}</button>)}</div></section>
    {available('/members')&&<section className="card"><h3>{content.sidebar.peopleTitle}</h3>{people.map(p=><div className="between gc-person" key={p.author.id}><Link className="row" href={url(postAuthorHref(p)!)}><Avatar name={p.author.name} src={p.author.profile?.avatar_path} disableDemoFallback/><div><b className="small">{p.author.name}</b><p className="small">{p.author.profile?.role}</p></div></Link><GrowthFollow post={p} canInteract={Boolean(member)} onJoin={onJoin}/></div>)}{!people.length&&<Link className="link" href={url('/members')}>{content.sidebar.directoryLabel}</Link>}</section>}
    <GrowthRelated content={content.related} scenario={scenario} story={story}/></aside>;
}
