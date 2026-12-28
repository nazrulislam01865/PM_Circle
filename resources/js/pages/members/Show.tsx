import type directoryCopy from '@/data/member-directory.json';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link, router } from '@inertiajs/react';
import { Share2 } from 'lucide-react';
import { ProfileCourseList, ProfileLearningCourses, type ProfileCourse } from '@/components/profile/ProfileLearningCourses';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { useState } from 'react';
import { GrowthDialog } from '@/components/profile/GrowthDialog';
import { ProfileShareDialog } from '@/components/profile/ProfileShareDialog';
import { ProfileMediaPreview } from '@/components/profile/ProfileMediaPreview';
import { ProfileOverviewSections } from '@/components/profile/ProfileOverviewSections';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { PlanBadge } from '@/components/pm/PlanBadge';
import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import type { ProfileData, RowData } from '@/components/profile/profileResumeFields';
import { PostCard, type PostPreview } from '@/components/community/PostCard';
import { AdjacentPagination } from '@/components/pm/Pagination';
import '@/../css/pm-growth-profile.css';

type Person = { id: number; name: string; role?: string | null; following?:boolean; canFollow?:boolean };
type ProfileTab = 'overview'|'posts'|'learning'|'background';
type NetworkKind = 'followers'|'following';
type Props = {
    copy: Pick<typeof directoryCopy, 'profileHeader' | 'profileOverview' | 'profileBackground' | 'profileSidebar' | 'profileDialogs'>;
    member: Person; overview: {profile: Omit<ProfileData,'email'|'phone'>; visibleFields: string[]; featuredProjectId?: number | null};
    posts: { data: PostPreview[]; next_cursor:string|null; previous_cursor:string|null };
    activeTab:ProfileTab; following:boolean; isOwnProfile:boolean; canFollow:boolean; canInteract:boolean;
    preview?:'owner'|'member'|'guest'|null; ownerRoute?:boolean; publicProfileUrl?:string|null;
    network?:{followers:number;following:number;people:Person[];kind:NetworkKind|null;page:number;more:boolean}|null;
    milestones?:{name:string}[]; suggestions?:Person[]; learningCourses?:ProfileCourse[];
};
const tabKeys: ProfileTab[] = ['overview', 'posts', 'learning', 'background'];
const initials=(name:string)=>name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()||'?';
const safeLink=(s:unknown)=>typeof s==='string' && /^https?:\/\//i.test(s) ? s : '';
const text=(s:unknown)=>typeof s==='string'||typeof s==='number'?String(s):'';
const h=(v:string)=>applicationUrl(v);
export default function Show({copy,member,overview,posts,activeTab,following,isOwnProfile,canFollow,canInteract,preview,ownerRoute=false,publicProfileUrl=null,network,milestones=[],suggestions=[],learningCourses=[]}:Props) {
    const profile=overview.profile, records=profile.editor_details?.records??{}, can=(key:string)=>overview.visibleFields.includes(key);
    const base='/members/'+member.id, editable=isOwnProfile&&(!preview||preview==='owner');
    // Only the member sees their own plan; visitors and previews as a visitor do not.
    const plan=usePage<{memberShell?:{plan?:string}|null}>().props.memberShell?.plan;
    const [share,setShare]=useState(false);
    const { available } = usePageVisibility();
    const link=(tab:ProfileTab=activeTab,more:Record<string,string>={})=>{
        const params=new URLSearchParams(ownerRoute ? {view:'owner',profile_tab:tab,...more} : {tab,...(preview&&preview!=='owner'?{preview}:{}),...more});
        return h((ownerRoute ? '/settings/profile' : base)+'?'+params.toString());
    };
    const links=can('portfolio_and_links') ? Array.from(new Set([profile.linkedin_url,profile.editor_details?.portfolio,profile.editor_details?.github,...(records.links??[]).map(r=>r.url)].map(safeLink).filter(Boolean))) : [];
    const skills=profile.skills??[], interests=(records.interests??[]).map(row=>text(row.title)).filter(Boolean);
    const merged=(db:RowData[], saved?:RowData[])=>[...(db??[]).map(r=>({...r,...saved?.find(x=>x.id===r.id)})),...(saved??[]).filter(r=>!db?.some(d=>r.id===d.id))];
    const list=(rows:RowData[], title:string, detail:string[], empty:string)=> rows.length?rows.map((r,i)=><div key={r.id??i} className="growth-profile-record"><strong>{text(r[title])}</strong><p>{detail.map(k=>text(r[k])).filter(Boolean).join(' · ')}</p></div>):<p>{empty}</p>;
    const tags=(items:string[], permitted:boolean)=> !permitted?<p>{copy.profileOverview.notShared}</p>:items.length?<div className="chiprow">{items.map((s,i)=><span className="tag" key={i}>{s}</span>)}</div>:<p>{copy.profileOverview.notAdded}</p>;
    const follow=(p:Person)=>{if(!canInteract){router.visit(h('/login'));return;}router.visit(h('/members/'+p.id+'/follow'),{method:p.following?'delete':'post',preserveScroll:true});};
    const person=(p:Person)=><div className="between growth-person" key={p.id}><Link className="row" href={h('/members/'+p.id)}><span className="avatar">{initials(p.name)}</span><span><b>{p.name}</b><small>{p.role}</small></span></Link>{!preview?.match(/^(member|guest)$/) && (p.canFollow||p.following)&&<button type="button" className="link" onClick={()=>follow(p)}>{p.following?copy.profileHeader.following:copy.profileHeader.follow}</button>}</div>;
    const backgroundGroups: [string,string,RowData[],string,string[]][] = [
        [copy.profileBackground.experience,'experience',merged(profile.experiences,records.experiences),'job_title',['organization','period']],
        [copy.profileBackground.education,'education',merged(profile.educations,records.educations),'degree',['institution','period','year']],
        [copy.profileBackground.certifications,'certifications_and_licences',merged(profile.certifications,records.certifications),'name',['issuing_organization','period','issue_month']],
        [copy.profileBackground.projects,'selected_projects',merged(profile.projects,records.projects),'title',['organization','role']],
        [copy.profileBackground.languages,'languages',records.languages??(profile.languages??[]).map(name=>({name})),'name',['proficiency']],
        [copy.profileBackground.honours,'awards_and_honours',records.awards??[],'name',['issuing_organization','award_month']],
    ];
    const compactFields = new Set(backgroundGroups.map(([,key])=>key));
    const previousDetails = overview.visibleFields.filter(key=>!compactFields.has(key));
    const profession=profile.role?.trim() || profile.headline?.trim();
    const location=profile.editor_details?.compact?.display_location?.trim() || [profile.city,profile.country].filter(Boolean).join(', ');
    return <GrowthLayout><Head title={member.name+' · PMwaypoint'}/>
        <section className={'wrap section growth-profile'+(isOwnProfile?' growth-profile--owner':'')}>
            {!isOwnProfile&&<Link className="link growth-member-directory-link" href={h('/members')}>{copy.profileHeader.directory}</Link>}
            <div className="card profilehead"><div className="cover"><ProfileMediaPreview src={profile.cover_photo_path} fallback={null}/></div><div className="profileinfo">
                <div className="between"><span className="avatar big"><ProfileMediaPreview src={profile.avatar_path} fallback={initials(member.name)}/></span>
                <div className="row growth-profile-actions">{editable?<><Link href={h('/settings/profile?tab=edit')} className="btn outline">{copy.profileHeader.edit}</Link><Link href={h('/dashboard?growth=overview')} className="btn">{copy.profileHeader.growth}</Link>{available('/dashboard/resume-assistant')&&<Link href={h('/dashboard/resume-assistant')} className="btn outline">{copy.profileHeader.resume}</Link>}</>:
                !isOwnProfile&&(canFollow||following)&&<button className="btn" onClick={()=>canInteract?router.visit(h(base+'/follow'),{method:following?'delete':'post',preserveScroll:true}):router.visit(h('/login'))}>{following?copy.profileHeader.following:copy.profileHeader.follow}</button>}
                {publicProfileUrl&&available(base)&&<button type="button" className="icon" aria-label={copy.profileHeader.share} onClick={()=>setShare(true)}><Share2 size={18}/></button>}</div></div>
                <div className="profile-identity"><div className="profile-identity-name"><h1 className="profile-identity-title">{profile.name}</h1>{editable&&plan&&<PlanBadge plan={plan} member/>}</div>{profession&&<p className="profile-profession">{profession}</p>}{location&&<p className="profile-location">{location}</p>}</div>
                {network&&<div className="row growth-profile-network">{(['followers','following'] as const).map(k=><Link key={k} className="link" href={link(activeTab,{network:k})} preserveScroll>{network[k]} {k}</Link>)}</div>}
            </div></div>
            <nav className="tabs" aria-label={copy.profileHeader.profileSections}>{tabKeys.map(key=><Link key={key} className={activeTab===key?'active':''} aria-current={activeTab===key?'page':undefined} href={link(key)} preserveScroll>{copy.profileHeader[key]}</Link>)}</nav>
            <div className="split"><div className="stack">
                {activeTab==='overview'&&<><section className="card"><h3>{copy.profileOverview.about}</h3><p>{can('professional_summary')?profile.about||copy.profileOverview.notAdded:copy.profileOverview.notShared}</p></section>
                    {can('learning_journey')&&<section className="card"><h3>{copy.profileOverview.journey}</h3><p>{copy.profileOverview.journeyDescription}</p><div className="chiprow" style={{marginTop:12}}><span className="tag green">{copy.profileOverview.journeyTag}</span></div>{learningCourses.length>0&&<ProfileCourseList courses={learningCourses} owner={editable}/>}</section>}
                    <section className="card"><h3>{copy.profileOverview.contributions}</h3>{posts.data.length?posts.data.slice(0,2).map(post=><p key={post.id}><Link href={h('/posts/'+post.id)}>{post.title||post.body}</Link></p>):<p>{copy.profileOverview.contributionsEmpty}</p>}</section></>}
                {activeTab==='posts'&&<>{posts.data.length?posts.data.map(post=><PostCard key={post.id} post={post} isGuest={!canInteract} onJoin={()=>router.visit(h('/login'))} onUpdated={()=>router.reload({only:['posts']})} onRemoved={()=>router.reload({only:['posts']})} onHiddenChange={()=>router.reload({only:['posts']})}/>):<div className="empty">{copy.profileOverview.contributionsEmpty}</div>}
                    <AdjacentPagination previous={posts.previous_cursor?link('posts',{cursor:posts.previous_cursor}):null} next={posts.next_cursor?link('posts',{cursor:posts.next_cursor}):null} label={copy.profileOverview.pagination} nextLabel={copy.profileOverview.olderPosts}/></>}
                {activeTab==='learning'&&<><ProfileLearningCourses courses={learningCourses} shared={can('learning_journey')} owner={editable}
                    recorded={can('courses_and_professional_development')?records.courses??[]:[]}/><section className="card"><h3>{copy.profileOverview.learning}</h3>{can('learning_journey')?<><p>{copy.profileOverview.topics}</p>{tags(skills,can('core_skills'))}<p>{copy.profileOverview.scoreNotice}</p></>:<p>{copy.profileOverview.learningPrivate}</p>}</section></>}
                {activeTab==='background'&&<>{backgroundGroups.map(([label,key,rows,field,details])=><section key={key} className="card"><h3>{label}</h3>{can(key)?list(rows,field,details,copy.profileOverview.notAdded):<p>{copy.profileBackground.notShared}</p>}</section>)}
                    {previousDetails.length>0&&<details className="card growth-full-professional"><summary>{copy.profileBackground.more}</summary><div className="stack">
                        <ProfileOverviewSections profile={{...profile,email:'',phone:''}} visibleFields={previousDetails}
                            featuredProjectId={overview.featuredProjectId ?? undefined}/>
                    </div></details>}</>}
            </div><aside className="sidebar stack">
                <section className="card"><h3>{copy.profileSidebar.skills}</h3>{tags(skills,can('core_skills'))}</section><section className="card"><h3>{copy.profileSidebar.interests}</h3>{tags(interests,can('interests'))}</section>
                <section className="card"><h3>{copy.profileSidebar.milestones}</h3>{tags(milestones.map(m=>m.name),can('earned_milestones'))}</section>
                <section className="card"><h3>{copy.profileSidebar.certifications}</h3>{can('certifications_and_licences')?list(merged(profile.certifications,records.certifications)||[],'name',[],copy.profileSidebar.noCertificates):<p>{copy.profileOverview.notShared}</p>}</section>
                <section className="card"><h3>{copy.profileSidebar.links}</h3>{links.length?links.map(s=><p key={s}><a href={s} rel="noopener noreferrer">{s}</a></p>):<p>{can('portfolio_and_links')?copy.profileSidebar.noLinks:copy.profileOverview.notShared}</p>}</section>
                {available(base)&&available('/members')&&<section className="card"><h3>{copy.profileSidebar.people}</h3>{suggestions.length?suggestions.map(person):<Link className="link" href={h('/members')}>{copy.profileSidebar.find}</Link>}</section>}
            </aside></div>
            {network?.kind&&<GrowthDialog heading={network.kind==='followers'?copy.profileDialogs.followers:copy.profileDialogs.following} close={()=>router.visit(link(),{preserveScroll:true})}>{network.people.length?network.people.map(person):<p>{copy.profileDialogs.empty}</p>}<div className="row">{network.page>1&&<Link href={link(activeTab,{network:network.kind,network_page:String(network.page-1)})}>{copy.profileDialogs.previous}</Link>}{network.more&&<Link href={link(activeTab,{network:network.kind,network_page:String(network.page+1)})}>{copy.profileDialogs.next}</Link>}</div></GrowthDialog>}
            {share&&publicProfileUrl&&available(base)&&<ProfileShareDialog copy={copy.profileDialogs} href={new URL(publicProfileUrl,window.location.origin).href} close={()=>setShare(false)}/>}
        </section></GrowthLayout>;
}
