import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import { Pencil, Trash2, Upload, X } from 'lucide-react';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { applicationUrl } from '@/lib/application-url';
import { SaveButton } from '@/components/pm/SaveButton';
import { ContactPhoneField, phoneProblem, type ContactForm } from './ContactPhoneField';
import { GrowthDialog } from './GrowthDialog';
import { alignedRecords, type ProfileData, type RowData } from './profileResumeFields';
import { ProfileImageCropDialog } from './ProfileImageCropDialog';
import { ProfileMediaPreview } from './ProfileMediaPreview';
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
// Set when the member opens a section from the menu, so focus follows them into it.
let openedFromMenu=false;
const parseList=(s:string,regex:RegExp)=>s.split(regex).map(v=>v.trim()).filter(Boolean);
export function GrowthProfileEditor({profile,contact,section:requested,groups,awards,canUseAssistant,resumeImportsVisible}:{profile:Data;contact:ContactForm;section:string;groups:ProfilePrivacyFieldGroup[];awards:Award[];canUseAssistant:boolean;resumeImportsVisible:boolean}) {
    const {available}=usePageVisibility();
    const section=nav.find(([id])=>id===requested)?.[0]??'basic';
    const label=nav.find(([id])=>section===id)![1];
    const data=alignedRecords(profile);
    const [busy,setBusy]=useState(false),[errors,setErrors]=useState<Record<string,string>>({}),[message,setMessage]=useState('');
    const [photoMessage,setPhotoMessage]=useState('');
    const [photo,setPhoto]=useState<{file:File;kind:'avatar'|'cover'}|null>(null),[entry,setEntry]=useState<RowData|null>(null),[remove,setRemove]=useState<RowData|null>(null);
    const [saved,setSaved]=useState(false),[removePhoto,setRemovePhoto]=useState<'avatar'|'cover'|null>(null);
    const heading=useRef<HTMLHeadingElement>(null),panel=useRef<HTMLElement>(null);
    const avatarInput=useRef<HTMLInputElement>(null),coverInput=useRef<HTMLInputElement>(null);
    const edited=()=>{setSaved(false);setMessage('');};
    useEffect(()=>{if(openedFromMenu){openedFromMenu=false;heading.current?.focus({preventScroll:true});}},[]);
    useEffect(()=>{if(Object.keys(errors).length)panel.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();},[errors]);
    // Up and down move between single-line fields. Tab, Enter, lists and text areas keep their normal behaviour.
    const moveBetweenFields=(e:KeyboardEvent<HTMLFormElement>)=>{
        if(!['ArrowDown','ArrowUp'].includes(e.key)||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
        if(!(e.target instanceof HTMLInputElement)||!['text','email','tel','url'].includes(e.target.type))return;
        const fields=Array.from(e.currentTarget.querySelectorAll<HTMLElement>('input:not([type=hidden]):not([type=file]),select,textarea'));
        const next=fields[fields.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)];
        if(next){e.preventDefault();next.focus();}
    };
    const patch=(values:Params)=>{if(busy)return;setBusy(true);setSaved(false);setMessage('');setErrors({});router.patch(h('/settings/profile/growth/'+section),values,{preserveScroll:true,preserveState:true,onSuccess:()=>{setEntry(null);setRemove(null);setSaved(true);setMessage('Changes saved.');},onError:e=>setErrors(e),onFinish:()=>setBusy(false)});};
    const submit=(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const fd=new FormData(e.currentTarget);const f=(k:string)=>String(fd.get(k)??'');
        if(section==='basic'){
            const problems:Record<string,string>={};
            if(!f('name').trim())problems.name='Enter your full name.';
            else if(f('name').length>255)problems.name='Use up to 255 characters for your name.';
            const phone=phoneProblem(f('phone'));if(phone)problems.phone=phone;
            if(Object.keys(problems).length){setSaved(false);setMessage('');setErrors(problems);return;}
            patch({name:f('name'),headline:f('headline'),location:f('location'),phone:f('phone'),timezone:f('timezone')});
        }
        if(section==='about')patch({about:f('about')});if(section==='skills')patch({skills:parseList(f('skills'),/[,\n]/),interests:parseList(f('interests'),/[,\n]/)});
        if(section==='links')patch({links:parseList(f('links'),/\n/)});
        if(section==='privacy')patch({visibility:f('visibility'),field_visibility:Object.fromEntries(groups.flatMap(g=>g.fields.map(({key})=>[key,f(key)])))});
    };
    const pickPhoto=(e:React.ChangeEvent<HTMLInputElement>,kind:'avatar'|'cover')=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;
        if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024){setErrors({photo:'Choose a JPG, PNG or WebP image of 5 MB or less.'});return;}setErrors({});setPhotoMessage('');setPhoto({file,kind});};
    const upload=(file:File,kind:'avatar'|'cover')=>{setPhoto(null);setBusy(true);setErrors({});const fd=new FormData();fd.append(kind==='avatar'?'avatar':'cover_photo',file);fd.append('tab','edit');
        router.post(h(kind==='avatar'?'/settings/profile/avatar':'/settings/profile/cover'),fd,{preserveScroll:true,onError:e=>setErrors(e),onSuccess:()=>setPhotoMessage(kind==='avatar'?'Profile photo saved.':'Cover photo saved.'),onFinish:()=>setBusy(false)});};
    const deletePhoto=(kind:'avatar'|'cover')=>{setBusy(true);setErrors({});setPhotoMessage('');router.delete(h('/settings/profile/'+kind),{preserveScroll:true,preserveState:true,
        onSuccess:()=>{setRemovePhoto(null);setPhotoMessage(kind==='avatar'?'Profile photo removed.':'Cover photo removed.');},onError:()=>setErrors({photo:'The image could not be removed. Try again.'}),onFinish:()=>setBusy(false)});};
    const photoControls=(kind:'avatar'|'cover',title:string,exists:boolean)=>{const input=kind==='avatar'?avatarInput:coverInput;return <div className="pm-photo-control" role="group" aria-label={title}>
        <b>{title}</b><small id={'pm-'+kind+'-hint'}>JPG, PNG or WebP · Up to 5 MB · {kind==='avatar'?'Square crop':'Wide banner crop'}</small>
        <input ref={input} type="file" hidden accept="image/png,image/webp,image/jpeg" onChange={e=>pickPhoto(e,kind)} disabled={busy}/>
        <div className="row"><button type="button" className="btn pm-photo-upload" disabled={busy} aria-describedby={'pm-'+kind+'-hint'} onClick={()=>input.current?.click()}><Upload size={16} aria-hidden="true"/>{exists?'Change '+title.toLowerCase():'Upload '+title.toLowerCase()}</button>
            {exists&&<button type="button" className="btn outline pm-photo-remove" disabled={busy} onClick={()=>setRemovePhoto(kind)}><Trash2 size={16} aria-hidden="true"/>Remove {title.toLowerCase()}</button>}</div>
    </div>;};
    const field=(k:string,title:string,val:string,req=false,type='text')=><label><span>{title}{req&&<span className="pm-required" aria-hidden="true"> *</span>}</span><input name={k} aria-describedby={errors[k]?'pm-error-'+k:undefined} type={type} defaultValue={val} required={req} aria-invalid={!!errors[k]}/>{errors[k]&&<small id={'pm-error-'+k} className="pm-field-error" role="alert">{errors[k]}</small>}</label>;
    const submitButton=<div className="pm-save-row"><SaveButton busy={busy} saved={saved}/><span className="small" role="status">{message}</span></div>;
    const inlineErrors=section==='basic'?['name','headline','location','phone','timezone','photo','avatar','cover_photo']:entry?Object.keys(errors):[];
    const otherErrors=Object.entries(errors).filter(([key])=>!inlineErrors.includes(key));
    const mapping=match[section];
    const recordValues=mapping?data[mapping[0]]:[];
    const allLinks=Array.from(new Set([profile.linkedin_url,profile.editor_details?.portfolio,profile.editor_details?.github,...(profile.editor_details?.records?.links??[]).map(r=>r.url)].filter((x):x is string=>typeof x==='string'&&!!x)));
    return <GrowthLayout><Head title="Edit profile"/><div className="wrap section growth-profile-editor">
        <nav className="row growth-profile-shortcuts" aria-label="Professional profile tools">
            <Link href={h('/settings/profile?view=owner')}>My profile</Link>
            <Link href={h('/settings/profile?tab=edit&mode=professional')}>Full professional editor</Link>
            {canUseAssistant && available('/settings/profile?tab=assistant') && <Link href={h('/settings/profile?tab=assistant')}>AI résumé assistant</Link>}
            {resumeImportsVisible && available('/settings/profile?tab=imports') && <Link href={h('/settings/profile?tab=imports')}>Résumé &amp; imports</Link>}
        </nav>
        <div className="intro"><h1>Edit profile</h1><p>Make your profile reflect who you are.</p></div>
        <div className="card growth-complete"><div className="between"><b>Profile completion</b><b>{profile.completeness}%</b></div><div className="bar" role="progressbar" aria-label="Profile completion" aria-valuenow={profile.completeness} aria-valuemin={0} aria-valuemax={100}><i style={{width:Math.min(100,Math.max(0,profile.completeness))+'%'}}/></div><p className="small">Add optional details when you are ready.</p></div>
        <div className="settings"><aside className="card side-nav">{nav.map(([key,name])=><Link key={key} href={edit(key)} onClick={()=>{openedFromMenu=true;}} className={section===key?'active':''} aria-current={section===key?'page':undefined}>{name}</Link>)}</aside>
        <section className="card" ref={panel}><h2 ref={heading} tabIndex={-1}>{label}</h2>{message&&(mapping||section==='achievements')&&<p role="status">{message}</p>}
        {section!=='basic'&&!profile.phone&&<div className="notice pm-contact-notice">Your contact number is missing. <Link className="link" href={edit('basic')}>Add it in Basic information</Link></div>}
        {otherErrors.length>0&&<ul className="pm-field-error" role="alert">{otherErrors.map(([key,v])=><li key={key}>{v}</li>)}</ul>}
        {section==='basic'?<form className="stack" noValidate onSubmit={submit} onKeyDown={moveBetweenFields} onChange={edited}>
            <div className="pm-photo-panel">
                <div className="pm-photo-cover"><ProfileMediaPreview src={profile.cover_photo_path} fallback={<span className="small">No cover photo available</span>}/></div>
                <div className="pm-photo-body">
                    <span className="avatar big"><ProfileMediaPreview src={profile.avatar_path} fallback={profile.name.trim().split(/\s+/).slice(0,2).map(part=>part.charAt(0)).join('').toUpperCase()||'?'}/></span>
                    {photoControls('avatar','Profile photo',!!profile.avatar_path)}
                    {photoControls('cover','Cover photo',!!profile.cover_photo_path)}
                </div>
                {(errors.photo||errors.avatar||errors.cover_photo)&&<small className="pm-field-error" role="alert">{errors.photo||errors.avatar||errors.cover_photo}</small>}{photoMessage&&<p className="pm-photo-status small" role="status">{photoMessage}</p>}
            </div>
            <div className="grid g2">{field('name','Full name',profile.name,true)}{field('headline','Professional headline',profile.headline)}{field('location','Location',profile.editor_details?.compact?.display_location??[profile.city,profile.country].filter(Boolean).join(', '))}<label>Email (private)<input type="email" value={profile.email} readOnly/>{available('/settings/account')&&<Link className="link" href={h('/settings/account')}>Change email in Account settings</Link>}</label></div>
            <ContactPhoneField contact={contact} error={errors.phone} timezoneError={errors.timezone} onEdit={edited}/>
            {submitButton}</form>
        :section==='about'?<form className="stack" onSubmit={submit} onChange={edited}><label>About you<textarea rows={6} name="about" maxLength={2000} defaultValue={profile.about}/></label>{submitButton}</form>
        :section==='skills'?<form className="stack" onSubmit={submit} onChange={edited}><label>Skills (comma separated)<textarea name="skills" defaultValue={profile.skills.join(', ')}/></label><label>Interests (comma separated)<textarea name="interests" defaultValue={(profile.editor_details?.records?.interests??[]).map(r=>r.title).join(', ')}/></label>{submitButton}</form>
        :section==='links'?<form className="stack" onSubmit={submit} onChange={edited}><label>Links (one per line)<textarea name="links" rows={5} defaultValue={allLinks.join('\n')}/></label>{submitButton}</form>
        :section==='achievements'?<div className="stack"><p>Choose which achievements appear on your public profile. Private scores and AI feedback never appear publicly.</p>{awards.length?awards.map(a=><label className="between" key={a.id}>{a.name}<select value={a.visibility} disabled={busy} onChange={e=>patch({badge:a.id,audience:e.target.value})}>{opts}</select></label>):<p>No earned milestones yet.</p>}<Link className="link" href={edit('privacy')}>Manage overall milestone visibility</Link></div>
        :section==='privacy'?<form className="stack" onSubmit={submit} onChange={edited}><div className="notice">The most restrictive permission wins. Your email, saved content, scores and AI feedback are private.</div><label className="between">Overall profile visibility<select name="visibility" defaultValue={profile.visibility}><option value="public">Public</option><option value="members_only">Members only</option><option value="private">Only me</option></select></label>{groups.map(g=><fieldset key={g.title}><legend>{g.title}</legend>{g.fields.map(f=><label className="between" key={f.key}>{f.label}<select name={f.key} defaultValue={profile.field_visibility[f.key]??'private'}>{opts}</select></label>)}</fieldset>)}{submitButton}<Link className="btn outline" href={h('/settings/profile?view=owner')}>View my profile</Link></form>
        :mapping&&<div className="stack">{recordValues.map((r,i)=><div className="card between" key={r.id??i}><div><h4>{String(r[mapping[1]]??'')}</h4><p>{[r[mapping[2]],r.period].filter(Boolean).join(' · ')}</p></div><div className="row"><button type="button" className="icon" disabled={busy} aria-label={'Edit '+label} onClick={()=>setEntry(r)}><Pencil size={16}/></button><button type="button" className="link" disabled={busy||!r.id} onClick={()=>setRemove(r)}>Remove</button></div></div>)}<button type="button" className="btn outline" onClick={()=>setEntry({})}>Add {label.toLowerCase()}</button></div>}
        </section></div>
        {entry&&mapping&&<GrowthDialog heading={'Edit '+label.toLowerCase()} close={()=>!busy&&setEntry(null)}><form className="stack" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);patch({action:'save',...(entry.id?{id:entry.id}:{}),title:String(f.get('title')),organization:String(f.get('organization')),period:String(f.get('period'))});}}>{field('title','Title',String(entry[mapping[1]]??''),true)}{field('organization','Organization',String(entry[mapping[2]]??''),true)}{field('period','Date / period',String(entry.period??''))}{Object.values(errors).map((v,i)=><small role="alert" key={i}>{v}</small>)}<button type="submit" className="btn" disabled={busy}>Save record</button></form></GrowthDialog>}
        {remove?.id&&<GrowthDialog heading={'Remove '+label.toLowerCase()+'?'} close={()=>!busy&&setRemove(null)}><p>This record will be removed from your profile.</p><div className="row"><button className="btn outline" onClick={()=>setRemove(null)}>Cancel</button><button className="btn" disabled={busy} onClick={()=>patch({action:'remove',id:remove.id!})}><X size={16}/>Remove</button></div></GrowthDialog>}
        {removePhoto&&<GrowthDialog heading={removePhoto==='avatar'?'Remove profile photo?':'Remove cover image?'} close={()=>!busy&&setRemovePhoto(null)}><p>{removePhoto==='avatar'?'Your initial will be shown instead.':'The default cover will be shown instead.'}</p><div className="row"><button type="button" className="btn outline" onClick={()=>setRemovePhoto(null)}>Keep it</button><button type="button" className="btn" disabled={busy} onClick={()=>deletePhoto(removePhoto)}><Trash2 size={16} aria-hidden="true"/>{busy?'Removing…':'Remove'}</button></div></GrowthDialog>}
        {photo&&<ProfileImageCropDialog file={photo.file} kind={photo.kind} onCancel={()=>setPhoto(null)} onConfirm={upload}/>}
    </div></GrowthLayout>;
}
