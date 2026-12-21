import { applicationUrl } from '@/lib/application-url';
import { Head, Link, router } from '@inertiajs/react';
import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { GrowthDialog } from '@/components/profile/GrowthDialog';
import { ProfileOverviewSections } from '@/components/profile/ProfileOverviewSections';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import type { ProfileData, RowData } from '@/components/profile/profileResumeFields';
import { PostCard, type PostPreview } from '@/components/community/PostCard';
import { AdjacentPagination } from '@/components/pm/Pagination';
import '@/../css/pm-growth-profile.css';

type Person = { id: number; name: string; role?: string | null; following?:boolean; canFollow?:boolean };
type ProfileTab = 'overview'|'posts'|'learning'|'background';
type NetworkKind = 'followers'|'following';
type Props = {
    member: Person; overview: {profile: Omit<ProfileData,'email'|'phone'>; visibleFields: string[]; featuredProjectId?: number | null};
    posts: { data: PostPreview[]; next_cursor:string|null; previous_cursor:string|null };
    activeTab:ProfileTab; following:boolean; isOwnProfile:boolean; canFollow:boolean; canInteract:boolean;
    preview?:'owner'|'member'|'guest'|null;
    network?:{followers:number;following:number;people:Person[];kind:NetworkKind|null;page:number;more:boolean}|null;
    milestones?:{name:string}[]; suggestions?:Person[];
};
const tabs: [ProfileTab,string][]=[['overview','Overview'],['posts','Activity'],['learning','Learning'],['background','Professional background']];
const initials=(name:string)=>name.trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase()||'?';
const safeLink=(s:unknown)=>typeof s==='string' && /^https?:\/\//i.test(s) ? s : '';
const text=(s:unknown)=>typeof s==='string'||typeof s==='number'?String(s):'';
const h=(v:string)=>applicationUrl(v);
export default function Show({member,overview,posts,activeTab,following,isOwnProfile,canFollow,canInteract,preview,network,milestones=[],suggestions=[]}:Props) {
    const profile=overview.profile, records=profile.editor_details?.records??{}, can=(key:string)=>overview.visibleFields.includes(key);
    const base='/members/'+member.id, editable=isOwnProfile&&(!preview||preview==='owner');
    const [share,setShare]=useState(false);
    const link=(tab:ProfileTab=activeTab,more:Record<string,string>={})=>{
        const params=new URLSearchParams({tab,...(preview&&preview!=='owner'?{preview}:{}),...more});
        return h(base+'?'+params.toString());
    };
    const links=can('portfolio_and_links') ? Array.from(new Set([profile.linkedin_url,profile.editor_details?.portfolio,profile.editor_details?.github,...(records.links??[]).map(r=>r.url)].map(safeLink).filter(Boolean))) : [];
    const skills=profile.skills??[], interests=(records.interests??[]).map(row=>text(row.title)).filter(Boolean);
    const merged=(db:RowData[], saved?:RowData[])=>[...(db??[]).map(r=>({...r,...saved?.find(x=>x.id===r.id)})),...(saved??[]).filter(r=>!db?.some(d=>r.id===d.id))];
    const list=(rows:RowData[], title:string, detail:string[], empty:string)=> rows.length?rows.map((r,i)=><div key={r.id??i} className="growth-profile-record"><strong>{text(r[title])}</strong><p>{detail.map(k=>text(r[k])).filter(Boolean).join(' · ')}</p></div>):<p>{empty}</p>;
    const tags=(items:string[], permitted:boolean)=> !permitted?<p>Not shared in this view.</p>:items.length?<div className="chiprow">{items.map((s,i)=><span className="tag" key={i}>{s}</span>)}</div>:<p>Not added yet.</p>;
    const follow=(p:Person)=>{if(!canInteract){router.visit(h('/login'));return;}router.visit(h('/members/'+p.id+'/follow'),{method:p.following?'delete':'post',preserveScroll:true});};
    const person=(p:Person)=><div className="between growth-person" key={p.id}><Link className="row" href={h('/members/'+p.id)}><span className="avatar">{initials(p.name)}</span><span><b>{p.name}</b><small>{p.role}</small></span></Link>{!preview?.match(/^(member|guest)$/) && (p.canFollow||p.following)&&<button type="button" className="link" onClick={()=>follow(p)}>{p.following?'Following':'Follow'}</button>}</div>;
    const location=profile.editor_details?.compact?.display_location??[profile.city,profile.country].filter(Boolean).join(', ');
    return <GrowthLayout><Head title={member.name+' · PMwaypoint'}/>
        <section className="wrap section growth-profile">
            <Link className="link growth-member-directory-link" href={h('/members')}>All members</Link>
            {isOwnProfile&&<label className="between growth-profile-preview"><span className="small">Profile preview</span><select aria-label="Profile preview" value={preview??'owner'} onChange={e=>router.visit(link(activeTab,{preview:e.target.value}))}><option value="owner">Owner</option><option value="member">Member</option><option value="guest">Guest</option></select></label>}
            <div className="card profilehead"><div className="cover">{profile.cover_photo_path&&<img src={h(profile.cover_photo_path)} alt=""/>}</div><div className="profileinfo">
                <div className="between"><span className="avatar big">{profile.avatar_path?<img src={h(profile.avatar_path)} alt=""/>:initials(member.name)}</span>
                <div className="row growth-profile-actions">{editable?<><Link href={h('/settings/profile?tab=edit')} className="btn outline">Edit profile</Link><Link href={h('/dashboard?growth=overview')} className="btn">My Growth</Link></>:
                !isOwnProfile&&(canFollow||following)&&<button className="btn" onClick={()=>canInteract?router.visit(h(base+'/follow'),{method:following?'delete':'post',preserveScroll:true}):router.visit(h('/login'))}>{following?'Following':'Follow'}</button>}
                <button type="button" className="icon" aria-label="Share profile" onClick={()=>setShare(true)}><Share2 size={18}/></button></div></div>
                <h1>{profile.name}</h1>{(profile.headline||profile.role)&&<h3>{profile.headline||profile.role}</h3>}{location&&<p>{location}</p>}{can('availability')&&profile.open_to_opportunities&&<span className="tag green">Open to opportunities</span>}
                {network&&<div className="row growth-profile-network">{(['followers','following'] as const).map(k=><Link key={k} className="link" href={link(activeTab,{network:k})} preserveScroll>{network[k]} {k}</Link>)}</div>}
            </div></div>
            <nav className="tabs" aria-label="Profile sections">{tabs.map(([key,label])=><Link key={key} className={activeTab===key?'active':''} aria-current={activeTab===key?'page':undefined} href={link(key)}>{label}</Link>)}</nav>
            <div className="split"><div className="stack">
                {activeTab==='overview'&&<><section className="card"><h3>About</h3><p>{can('professional_summary')?profile.about||'Not added yet.':'Not shared in this view.'}</p></section>
                    {can('learning_journey')&&<section className="card"><h3>Learning journey</h3><p>Learning through practical challenges and reading.</p><div className="chiprow" style={{marginTop:12}}><span className="tag green">Continuous learning</span></div></section>}
                    <section className="card"><h3>Recent contributions</h3>{posts.data.length?posts.data.slice(0,2).map(post=><p key={post.id}><Link href={h('/posts/'+post.id)}>{post.title||post.body}</Link></p>):<p>No public contributions yet.</p>}</section></>}
                {activeTab==='posts'&&<>{posts.data.length?posts.data.map(post=><PostCard key={post.id} post={post} isGuest={!canInteract} onJoin={()=>router.visit(h('/login'))} onUpdated={()=>router.reload({only:['posts']})} onRemoved={()=>router.reload({only:['posts']})} onHiddenChange={()=>router.reload({only:['posts']})}/>):<div className="empty">No public contributions yet.</div>}
                    <AdjacentPagination previous={posts.previous_cursor?link('posts',{cursor:posts.previous_cursor}):null} next={posts.next_cursor?link('posts',{cursor:posts.next_cursor}):null} label="Member post pages" nextLabel="Older posts"/></>}
                {activeTab==='learning'&&<section className="card"><h3>Learning &amp; practice</h3>{can('learning_journey')?<><p>Professional development topics</p>{tags(skills,can('core_skills'))}<p>Scores and AI feedback remain private.</p></>:<p>Learning activity is private.</p>}</section>}
                {activeTab==='background'&&<>{([['Experience','experience',merged(profile.experiences,records.experiences),'job_title',['organization','period']],['Education','education',merged(profile.educations,records.educations),'degree',['institution','period','year']],['Certifications','certifications_and_licences',merged(profile.certifications,records.certifications),'name',['issuing_organization','period','issue_month']]] as [string,string,RowData[],string,string[]][]).map(([label,key,rows,field,details])=><section key={key} className="card"><h3>{label}</h3>{can(key)?list(rows||[],field,details,'Not added yet.'):<p>Not shared.</p>}</section>)}
                    <details className="card growth-full-professional"><summary>More professional details</summary><div className="stack">
                        <ProfileOverviewSections profile={{...profile,email:'',phone:''}} visibleFields={overview.visibleFields}
                            featuredProjectId={overview.featuredProjectId ?? undefined}/>
                    </div></details></>}
            </div><aside className="sidebar stack">
                <section className="card"><h3>Skills</h3>{tags(skills,can('core_skills'))}</section><section className="card"><h3>Interests</h3>{tags(interests,can('interests'))}</section>
                <section className="card"><h3>Milestones</h3>{tags(milestones.map(m=>m.name),can('earned_milestones'))}</section>
                <section className="card"><h3>Certifications</h3>{can('certifications_and_licences')?list(merged(profile.certifications,records.certifications)||[],'name',[],'No public certifications.'):<p>Not shared in this view.</p>}</section>
                <section className="card"><h3>Professional links</h3>{links.length?links.map(s=><p key={s}><a href={s} rel="noopener noreferrer">{s}</a></p>):<p>{can('portfolio_and_links')?'No links added.':'Not shared in this view.'}</p>}</section>
                <section className="card"><h3>People to follow</h3>{suggestions.length?suggestions.map(person):<Link className="link" href={h('/members')}>Find members</Link>}</section>
            </aside></div>
            {network?.kind&&<GrowthDialog heading={network.kind==='followers'?'Followers':'Following'} close={()=>router.visit(link(),{preserveScroll:true})}>{network.people.length?network.people.map(person):<p>No members to display.</p>}<div className="row">{network.page>1&&<Link href={link(activeTab,{network:network.kind,network_page:String(network.page-1)})}>Previous</Link>}{network.more&&<Link href={link(activeTab,{network:network.kind,network_page:String(network.page+1)})}>Next</Link>}</div></GrowthDialog>}
            {share&&<GrowthDialog heading="Share profile" close={()=>setShare(false)}><label>Profile link<input type="text" readOnly onFocus={e=>e.target.select()} value={new URL(h(base),window.location.origin).href}/></label></GrowthDialog>}
        </section></GrowthLayout>;
}
