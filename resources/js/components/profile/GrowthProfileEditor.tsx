import { useState, type FormEvent } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import { Pencil, X } from 'lucide-react';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { applicationUrl } from '@/lib/application-url';
import { GrowthDialog } from './GrowthDialog';
import { alignedRecords, type ProfileData, type RowData } from './profileResumeFields';
import { ProfileImageCropDialog } from './ProfileImageCropDialog';
import type { ProfilePrivacyFieldGroup } from './ProfilePrivacyTab';
import '@/../css/pm-growth-profile.css';

const nav = [['basic','Basic information'],['about','About'],['experience','Experience'],['education','Education'],['certifications','Certifications'],['skills','Skills & interests'],['links','Professional links'],['achievements','Achievements'],['privacy','Privacy']] as const;
type Params = Record<string,string|number|string[]|Record<string,string>>;
type Data=ProfileData & {id:number;completeness:number;field_visibility:Record<string,string>;visibility:string};
type Award={id:string;name:string;visibility:string};
const h=applicationUrl;
const opts=<><option value="public">Public</option><option value="community">Members only</option><option value="private">Only me</option></>;
const edit=(section:string)=>h('/settings/profile?tab=edit&section='+section);
const match:Record<string,[ 'experiences'|'educations'|'certifications',string,string]>={experience:['experiences','job_title','organization'],education:['educations','degree','institution'],certifications:['certifications','name','issuing_organization']};
const parseList=(s:string,regex:RegExp)=>s.split(regex).map(v=>v.trim()).filter(Boolean);
export function GrowthProfileEditor({profile,section:requested,groups,awards,canUseAssistant,resumeImportsVisible}:{profile:Data;section:string;groups:ProfilePrivacyFieldGroup[];awards:Award[];canUseAssistant:boolean;resumeImportsVisible:boolean}) {
    const {available}=usePageVisibility();
    const section=nav.find(([id])=>id===requested)?.[0]??'basic';
    const label=nav.find(([id])=>section===id)![1];
    const data=alignedRecords(profile);
    const [busy,setBusy]=useState(false),[errors,setErrors]=useState<Record<string,string>>({}),[message,setMessage]=useState('');
    const [photo,setPhoto]=useState<{file:File;kind:'avatar'|'cover'}|null>(null),[entry,setEntry]=useState<RowData|null>(null),[remove,setRemove]=useState<RowData|null>(null);
    const patch=(values:Params)=>{if(busy)return;setBusy(true);setMessage('');setErrors({});router.patch(h('/settings/profile/growth/'+section),values,{preserveScroll:true,preserveState:true,onSuccess:()=>{setEntry(null);setRemove(null);setMessage('Changes saved.');},onError:e=>setErrors(e),onFinish:()=>setBusy(false)});};
    const submit=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const fd=new FormData(e.currentTarget);const f=(k:string)=>String(fd.get(k)??'');
        if(section==='basic')patch({name:f('name'),headline:f('headline'),location:f('location')});
        if(section==='about')patch({about:f('about')});if(section==='skills')patch({skills:parseList(f('skills'),/[,\n]/),interests:parseList(f('interests'),/[,\n]/)});
        if(section==='links')patch({links:parseList(f('links'),/\n/)});
        if(section==='privacy')patch({visibility:f('visibility'),field_visibility:Object.fromEntries(groups.flatMap(g=>g.fields.map(({key})=>[key,f(key)])))});
    };
    const pickPhoto=(e:React.ChangeEvent<HTMLInputElement>,kind:'avatar'|'cover')=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;
        if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){setErrors({photo:'Choose a JPG, PNG or WebP image of 5 MB or less.'});return;}setPhoto({file,kind});};
    const upload=(file:File,kind:'avatar'|'cover')=>{setPhoto(null);setBusy(true);setErrors({});const fd=new FormData();fd.append(kind==='avatar'?'avatar':'cover_photo',file);fd.append('tab','edit');
        router.post(h(kind==='avatar'?'/settings/profile/avatar':'/settings/profile/cover'),fd,{preserveScroll:true,onError:e=>setErrors(e),onSuccess:()=>setMessage('Photo saved.'),onFinish:()=>setBusy(false)});};
    const field=(k:string,title:string,val:string,req=false,type='text')=><label>{title}<input name={k} type={type} defaultValue={val} required={req} aria-invalid={!!errors[k]}/>{errors[k]&&<small role="alert">{errors[k]}</small>}</label>;
    const submitButton=<button className="btn" type="submit" disabled={busy}>{busy?'Saving…':'Save changes'}</button>;
    const mapping=match[section];
    const recordValues=mapping?data[mapping[0]]:[];
    const allLinks=Array.from(new Set([profile.linkedin_url,profile.editor_details?.portfolio,profile.editor_details?.github,...(profile.editor_details?.records?.links??[]).map(r=>r.url)].filter((x):x is string=>typeof x==='string'&&!!x)));
    return <GrowthLayout><Head title="Edit profile"/><div className="wrap section growth-profile-editor">
        <nav className="row growth-profile-shortcuts" aria-label="Professional profile tools">
            <Link href={h('/members/'+profile.id)}>My profile</Link>
            <Link href={h('/settings/profile?tab=edit&mode=professional')}>Full professional editor</Link>
            {canUseAssistant && available('/settings/profile?tab=assistant') && <Link href={h('/settings/profile?tab=assistant')}>AI résumé assistant</Link>}
            {resumeImportsVisible && available('/settings/profile?tab=imports') && <Link href={h('/settings/profile?tab=imports')}>Résumé &amp; imports</Link>}
        </nav>
        <div className="intro"><h1>Edit profile</h1><p>Make your profile reflect who you are.</p></div>
        <div className="card growth-complete"><div className="between"><b>Profile completion</b><b>{profile.completeness}%</b></div><div className="bar" role="progressbar" aria-label="Profile completion" aria-valuenow={profile.completeness} aria-valuemin={0} aria-valuemax={100}><i style={{width:Math.min(100,Math.max(0,profile.completeness))+'%'}}/></div><p className="small">Add optional details when you are ready.</p></div>
        <div className="settings"><aside className="card side-nav">{nav.map(([key,name])=><Link key={key} href={edit(key)} className={section===key?'active':''} aria-current={section===key?'page':undefined}>{name}</Link>)}</aside>
        <section className="card"><h2>{label}</h2>{message&&<p role="status">{message}</p>}
        {Object.keys(errors).length>0&&<ul role="alert">{Object.entries(errors).map(([key,v])=><li key={key}>{v}</li>)}</ul>}
        {section==='basic'?<form className="stack" onSubmit={submit}><div className="row"><span className="avatar big">{profile.avatar_path?<img src={h(profile.avatar_path)} alt=""/>:profile.name.charAt(0)}</span><label>Profile photo<input type="file" accept="image/png,image/webp,image/jpeg" onChange={e=>pickPhoto(e,'avatar')} disabled={busy}/></label></div><label>Cover image<input type="file" accept="image/png,image/webp,image/jpeg" onChange={e=>pickPhoto(e,'cover')} disabled={busy}/></label><div className="grid g2">{field('name','Full name',profile.name,true)}{field('headline','Professional headline',profile.headline)}{field('location','Location',profile.editor_details?.compact?.display_location??[profile.city,profile.country].filter(Boolean).join(', '))}<label>Email (private)<input type="email" value={profile.email} readOnly/>{available('/settings/account')&&<Link className="link" href={h('/settings/account')}>Change email in Account settings</Link>}</label></div>{submitButton}</form>
        :section==='about'?<form className="stack" onSubmit={submit}><label>About you<textarea rows={6} name="about" maxLength={2000} defaultValue={profile.about}/></label>{submitButton}</form>
        :section==='skills'?<form className="stack" onSubmit={submit}><label>Skills (comma separated)<textarea name="skills" defaultValue={profile.skills.join(', ')}/></label><label>Interests (comma separated)<textarea name="interests" defaultValue={(profile.editor_details?.records?.interests??[]).map(r=>r.title).join(', ')}/></label>{submitButton}</form>
        :section==='links'?<form className="stack" onSubmit={submit}><label>Links (one per line)<textarea name="links" rows={5} defaultValue={allLinks.join('\n')}/></label>{submitButton}</form>
        :section==='achievements'?<div className="stack"><p>Choose which achievements appear on your public profile. Private scores and AI feedback never appear publicly.</p>{awards.length?awards.map(a=><label className="between" key={a.id}>{a.name}<select value={a.visibility} disabled={busy} onChange={e=>patch({badge:a.id,audience:e.target.value})}>{opts}</select></label>):<p>No earned milestones yet.</p>}<Link className="link" href={edit('privacy')}>Manage overall milestone visibility</Link></div>
        :section==='privacy'?<form className="stack" onSubmit={submit}><div className="notice">The most restrictive permission wins. Your email, saved content, scores and AI feedback are private.</div><label className="between">Overall profile visibility<select name="visibility" defaultValue={profile.visibility}><option value="public">Public</option><option value="members_only">Members only</option><option value="private">Only me</option></select></label>{groups.map(g=><fieldset key={g.title}><legend>{g.title}</legend>{g.fields.map(f=><label className="between" key={f.key}>{f.label}<select name={f.key} defaultValue={profile.field_visibility[f.key]??'private'}>{opts}</select></label>)}</fieldset>)}{submitButton}<Link className="btn outline" href={h('/members/'+profile.id)}>Preview profile</Link></form>
        :mapping&&<div className="stack">{recordValues.map((r,i)=><div className="card between" key={r.id??i}><div><h4>{String(r[mapping[1]]??'')}</h4><p>{[r[mapping[2]],r.period].filter(Boolean).join(' · ')}</p></div><div className="row"><button type="button" className="icon" disabled={busy} aria-label={'Edit '+label} onClick={()=>setEntry(r)}><Pencil size={16}/></button><button type="button" className="link" disabled={busy||!r.id} onClick={()=>setRemove(r)}>Remove</button></div></div>)}<button type="button" className="btn outline" onClick={()=>setEntry({})}>Add {label.toLowerCase()}</button></div>}
        </section></div>
        {entry&&mapping&&<GrowthDialog heading={'Edit '+label.toLowerCase()} close={()=>!busy&&setEntry(null)}><form className="stack" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);patch({action:'save',...(entry.id?{id:entry.id}:{}),title:String(f.get('title')),organization:String(f.get('organization')),period:String(f.get('period'))});}}>{field('title','Title',String(entry[mapping[1]]??''),true)}{field('organization','Organization',String(entry[mapping[2]]??''),true)}{field('period','Date / period',String(entry.period??''))}{Object.values(errors).map((v,i)=><small role="alert" key={i}>{v}</small>)}<button type="submit" className="btn" disabled={busy}>Save record</button></form></GrowthDialog>}
        {remove?.id&&<GrowthDialog heading={'Remove '+label.toLowerCase()+'?'} close={()=>!busy&&setRemove(null)}><p>This record will be removed from your profile.</p><div className="row"><button className="btn outline" onClick={()=>setRemove(null)}>Cancel</button><button className="btn" disabled={busy} onClick={()=>patch({action:'remove',id:remove.id!})}><X size={16}/>Remove</button></div></GrowthDialog>}
        {photo&&<ProfileImageCropDialog file={photo.file} kind={photo.kind} onCancel={()=>setPhoto(null)} onConfirm={upload}/>}
    </div></GrowthLayout>;
}
