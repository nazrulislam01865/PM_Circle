import type communityPublic from '@/data/community-public.json';
import { Link, usePage } from '@inertiajs/react';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { Avatar } from '@/components/pm/Avatar';
import { GrowthFollow, type GrowthPostPreview } from './GrowthPost';
import { postHeading } from './DiscussionRow';
import type { RequestToJoin } from '@/components/home/HomeEngagement';
import { applicationUrl as url } from '@/lib/application-url';
import type { DashboardShellData } from '@/types/dashboard';
type Scenario={slug:string;title:string;summary:string};
type Story={slug:string;title:string};
export type FocusPost={id:number;title:string|null;body:string;comments_count:number};
export function GrowthRelated({content,scenario,story}: {content:typeof communityPublic.related;scenario?:Scenario|null;story?:Story|null}){
    const {available}=usePageVisibility();
    const {growthNewsroomEnabled}=usePage<{growthNewsroomEnabled?:boolean}>().props;
    return <>{available('/daily-challenge')&&<section className="card"><h3>{content.challengeTitle}</h3><p>{scenario?.title??content.challengeEmptyText}</p><Link className="link" href={url(scenario?'/scenarios/'+encodeURIComponent(scenario.slug):'/daily-challenge')}>{scenario?content.challengeLabel:content.libraryLabel}</Link></section>}
    {growthNewsroomEnabled!==false&&story!==undefined&&available('/newsroom')&&<section className="card"><h3>{content.newsTitle}</h3><p>{story?.title??content.newsEmptyText}</p><Link className="link" href={url(story?'/newsroom/'+encodeURIComponent(story.slug):'/newsroom')}>{story?content.articleLabel:content.newsLabel}</Link></section>}</>;
}
export type NewMember={id:number;name:string;role:string|null;avatar_path:string|null;following:boolean};
export function GrowthAside({content,newMembers,focus,browsing,member,onJoin}:{/** Suggestions come from the community, never from a member's own lists. */browsing:boolean;focus?:FocusPost|null;content:Pick<typeof communityPublic, 'sidebar'>;newMembers:NewMember[];member?:DashboardShellData|null;onJoin:RequestToJoin}){
    const {available}=usePageVisibility();
    return <aside className="sidebar stack">{!member&&<section className="card"><h2>{content.sidebar.joinTitle}</h2><p>{content.sidebar.joinDescription}</p><Link className="btn" href={url('/register')}>{content.sidebar.joinLabel}</Link></section>}
    {browsing&&<section className="card"><h2>{content.sidebar.focusTitle}</h2>{focus?<><Link className="gc-focus-title" href={url('/posts/'+focus.id)}>{postHeading(focus)}</Link><p className="small">{focus.comments_count} {focus.comments_count===1?'comment':'comments'}</p></>:<p>{content.sidebar.focusEmptyText}</p>}</section>}
    {available('/members')&&<section className="card"><h2>{content.sidebar.peopleTitle}</h2>{newMembers.map(m=><div className="between gc-person" key={m.id}><Link className="row" href={url('/members/'+m.id)}><Avatar name={m.name} src={m.avatar_path} disableDemoFallback/><div><b className="small" translate="no">{m.name}</b><p className="small">{m.role}</p></div></Link><GrowthFollow post={{author:{id:m.id,name:m.name,profile_url:'/members/'+m.id},viewer_follows:m.following} as GrowthPostPreview} canInteract={Boolean(member)} onJoin={onJoin}/></div>)}<Link className="link" href={url('/members')}>{content.sidebar.directoryLabel}</Link></section>}</aside>;
}
