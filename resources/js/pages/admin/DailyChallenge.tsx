import { RequestAllowanceShortcut } from '@/components/admin/ai/RequestAllowanceShortcut';
import { useAdminAccess } from '@/lib/admin-access';
import { ReportRowAction, ReportRowActions } from '@/components/admin/career-trends/ReportRowActions';
import { applicationUrl } from '@/lib/application-url';
import { aiFailureMessage as diagnostic } from '@/lib/ai-failure-message';
import { AdminTabLabel } from '@/components/admin/AdminTabLabel';
import { EditorialImageConnectionPicker } from '@/components/admin/ai/EditorialImageConnectionPicker';
import { ImageRulesEditor, Switch, defaultImageRules, type ImageRules } from '@/components/admin/ai/ImageRulesEditor';
import { Link, router, useForm } from '@inertiajs/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GenerationProgress, GenerationUsage, type GenUsage } from '@/components/admin/ai/GenerationUsage';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { retryAfterSeconds } from '@/components/admin/ai/diagnostic-retry';
import { LinkedPagination } from '@/components/pm/Pagination';
import { ArrowLeft, Pencil, RefreshCw, Plus, Trash2, Eye, ImagePlus, Send, ClipboardCheck } from 'lucide-react';
import { Panel, Field, CheckField, ConnectionPanel, SettingsDisclosure, type Connection } from '@/components/admin/ai/SettingsShared';

const base = '/admin/ai/daily-challenge/workspace';
const legacy = '/admin/ai/daily-challenge';
const tabs = [{key:'schedule',title:'Schedule'},{key:'content',title:'Topics & content'},{key:'ai',title:'AI & fallback'},{key:'history',title:'Run history'}];
const choices = (values: [string,string][]) => values.map(([value,label])=>({value,label}));
const fmt = (value: string | null | undefined) => value ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00+06:00` : /Z$|[+-]\d\d:\d\d$/.test(value) ? value : `${value.replace(' ','T')}Z`).toLocaleDateString('en-GB',{timeZone:'Asia/Dhaka',day:'2-digit',month:'short',year:'numeric'}) : '—';
const stamp = (value:string) => `${fmt(value)} · ${new Date(/Z$|[+-]\d\d:\d\d$/.test(value)?value:`${value.replace(' ','T')}Z`).toLocaleTimeString('en-GB',{timeZone:'Asia/Dhaka',hour:'2-digit',minute:'2-digit'})}`;
const label = (status:string) => (({completed:'Completed',running:'Running',cancelled:'Cancelled',ready:'Ready',unknown:'Awaiting confirmation',pending_review:'Pending approval',pending_approval:'Pending approval',scheduled:'Scheduled',approved:'Approved',published:'Published',closed:'Closed',queued:'Queued',failed:'Failed'} as Record<string,string>)[status] ?? (status==='provider_status_unknown'?'Awaiting confirmation':status.replaceAll('_',' ')));
type Settings = {enabled:boolean;auto_publish:boolean;auto_review:boolean;publish_time:string;generate_time:string;frequency:string;weekly_day:string;expiry_hours:number;max_reviews_per_user_daily:number};
type RubricCriterion = {key:string;description:string;max_points:number};
type Rules = {start_date?:string;publish_days?:number[];publish_dates?:string[];image_rules?:ImageRules|null;fixed_rubric?:RubricCriterion[];cover_enabled:boolean;cover_prompt:string;topics:string;keywords:string;cooldown:number;similarity:number;beginner:number;intermediate:number;advanced:number;tone:string;guidance:string;tags:string;title:string;situation:string;question:string;takeaway:string;facts:string;tag_instruction:string;criteria:string;timeout:number;retries:number;fallback:string;notify:string};
type Attempt = {id:number;status:string;model:string;error_code:string|null;generation_diagnostics:string|null;created_at:string;completed_at:string|null};
type Draft = {usage?:GenUsage|null;review_content?:Content|null;created_by_ai:boolean;publication_block?:string|null;publication_expires_at?:string|null;attempt_history?:Attempt[];correction_at:string|null;draft_updated_at:string|null;request_created_at:string|null;request_updated_at:string|null;generated_at:string|null;completed_at:string|null;lease_until:string|null;retry_at:string|null;can_retry:boolean;keywords:string[];timeout_seconds:number;cover_ready?:boolean;cover_status?:string|null;cover_error_code?:string|null;id:number;title:string;topic:string;difficulty:string;status:string;slot_key:string;publication_at:string|null;created_at:string;has_payload:boolean;generation_attempts:number;error_code:string|null;generation_diagnostics?:string|null;request_status:string|null};
type Published = {usage?:GenUsage|null;cover_ready:boolean;cover_draft_id:number|null;cover_status:string|null;cover_error_code:string|null;ai_generated:boolean;published_at:string|null;id:number;title:string;focus:string;difficulty:string;status:string;daily_slot:string;expires_at:string|null;slug:string};
type Page<T> = {data:T[];prev_page_url:string|null;next_page_url:string|null};
type ChallengePage<T> = Page<T> & {current_page:number;last_page:number;from:number|null;to:number|null;total:number;links:{url:string|null;label:string;active:boolean}[]};
type HistoryView = 'runs'|'reviews'|'publications'|'audit';
type ReviewRun = {id:number;title:string;ai_review_status:string|null;ai_score:number|null;ai_review_error_code:string|null;created_at:string;request_id:number|null;request_status:string|null;model:string|null};
type Run = {id:number;subject_id:number|null;model:string;provider:string;created_at:string;completed_at:string|null;slot_key:string|null;subject_type:string;feature_code:string;status:string;updated_at:string;error_code:string|null;generation_diagnostics?:string|null;request_status:string|null};
type Audit = {id:number;action:string;reason:string;created_at:string;name:string|null};
type Content = {title:string;summary:string;situation:string;learner_prompt:string;known_facts:string[];topics:string[];difficulty:string;focus:string;rubric_criteria:{key:string;description:string;max_points:number}[]};
type WorkspaceConnection = Connection & { provider?: string; provider_name?: string | null };
type ScheduleOption = {value:string;label:string};
type Props = {reviewDraftId?:number;reviewReturnPage?:number;historyView?:HistoryView;runStatus?:string;challengeList?:'drafts'|'published'|'failed';frequencyOptions?:ScheduleOption[];weekdayOptions?:ScheduleOption[];serverNow:string;nextGenerationAt?:string|null;coverModel:string;coverConnection?:string;coverSize?:string;section:string;tab:string;settings:Settings;rules:Rules;today:string;notice:string|null;status?:string;drafts?:ChallengePage<Draft>|null;published?:ChallengePage<Published>|null;runs?:Page<Run>;reviews?:Page<ReviewRun>;audit?:Page<Audit>;connection?:WorkspaceConnection;reviewConnection?:WorkspaceConnection;timeout?:number;publications?:Page<{id:number;title:string;daily_slot:string;status:string;published_at:string}>;retryableErrors:string[]};
const blank = ():Content => ({title:'',summary:'',situation:'',learner_prompt:'',known_facts:['',''],topics:[],difficulty:'Beginner',focus:'',rubric_criteria:[{key:'analysis',description:'',max_points:5},{key:'decision',description:'',max_points:5}]});
const remaining = (at:string|null|undefined, now:number) => at && Number.isFinite(Date.parse(at)) ? Math.max(0, Math.ceil((Date.parse(at)-now)/1000)) : 0;
const duration = (seconds:number) => {
    const s=Math.max(0,Math.floor(seconds));
    return `${Math.floor(s/3600).toString().padStart(2,'0')}:${Math.floor(s%3600/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`;
};
function PublicationCountdown({row,now}:{row:Draft;now:number}) {
    if(!row.publication_at || !row.slot_key.startsWith('daily-scenario:') || ['failed','cancelled','published'].includes(row.status)) return null;
    const seconds=remaining(row.publication_at,now);
    const expired=!!row.publication_expires_at&&Date.parse(row.publication_expires_at)<=now;
    return <div className="pm-dc-publication-clock">
        {expired?<strong>Publication window ended</strong>:seconds>0?<><small>{row.publication_block?'Scheduled time in':'Publishes in'}</small><strong className="pm-dc-clock">{duration(seconds)}</strong></>:<strong>{row.publication_block?'Publication on hold':'Awaiting publication'}</strong>}
        {row.publication_block&&<small>{row.publication_block}</small>}
    </div>;
}
function draftStatus(row:Draft,now:number,settings:Settings) {
    if(row.request_status==='running')return 'Generating';
    if(row.request_status==='provider_status_unknown')return 'Awaiting confirmation';
    if(row.request_status==='queued')return 'queued';
    if(['failed','cancelled','published'].includes(row.status))return row.status;
    if(row.status==='pending_review')return row.has_payload?'pending_approval':'Draft';
    if(row.status==='scheduled'&&!settings.auto_publish)return 'pending_approval';
    if(row.publication_at&&['approved','scheduled'].includes(row.status)){
        if(row.publication_expires_at&&Date.parse(row.publication_expires_at)<=now)return 'Publication window ended';
        if(row.publication_block)return 'Publication on hold';
        return remaining(row.publication_at,now)>0?'scheduled':'Awaiting publication';
    }
    return row.status;
}
function DraftActivity({row, now}:{row:Draft;now:number}) {
    const active=['queued','running'].includes(row.request_status??'');
    const firstFailure=row.attempt_history?.findIndex(attempt=>!!attempt.error_code)??-1;
    const firstFailedAttempt=firstFailure>=0?row.attempt_history?.[firstFailure]:undefined;
    const cover=['queued','running'].includes(row.cover_status??'');
    return <div className="pm-dc-activity">
        {active?<GenerationProgress title="Generating challenge" queued={row.request_status==='queued'} usage={row.usage}/>:cover?<GenerationProgress title="Generating cover image" queued={row.cover_status==='queued'} usage={row.usage}/>:<GenerationUsage usage={row.usage}/>}
        <small>Drafted: {stamp(row.created_at)}</small>
        {row.generated_at&&<small>Generated: {stamp(row.generated_at)}</small>}
        {row.completed_at&&!row.generated_at&&<small>Attempt ended: {stamp(row.completed_at)}</small>}
        {row.publication_at&&<small>Publication: {stamp(row.publication_at)}</small>}
        <PublicationCountdown row={row} now={now}/>
        {row.request_status==='queued'&&row.correction_at&&remaining(row.correction_at,now)>0&&<small className="pm-dc-clock">Correction starts in {duration(remaining(row.correction_at,now))}</small>}
        {active&&row.request_created_at&&<small className="pm-dc-clock">{row.request_status==='running'?'Generating':'Waiting for worker'} · {duration((now-Date.parse(row.request_created_at))/1000)} elapsed</small>}
        {active&&row.lease_until&&<small>Queue lease: {duration(remaining(row.lease_until,now))} remaining</small>}
        {row.can_retry&&row.retry_at&&<small className="pm-dc-clock">{remaining(row.retry_at,now)>0?`Retry available in ${duration(remaining(row.retry_at,now))}`:'Retry available'} · {stamp(row.retry_at)}</small>}
        {firstFailedAttempt?.error_code&&<small className="pm-admin-error">Attempt {firstFailure+1}: {diagnostic(firstFailedAttempt.error_code,firstFailedAttempt.generation_diagnostics)}</small>}
        {row.request_status==='provider_status_unknown'&&<small>Awaiting reconciliation — retry blocked</small>}
        {(row.request_created_at||row.draft_updated_at||row.generation_attempts>0)&&<details className="pm-dc-activity-details"><summary>More activity{row.generation_attempts>0?` · ${row.generation_attempts} attempt${row.generation_attempts===1?'':'s'}`:''}</summary>{row.request_created_at&&<small>Queued: {stamp(row.request_created_at)}</small>}{row.draft_updated_at&&<small>Updated: {stamp(row.draft_updated_at)}</small>}{row.generation_attempts>0&&<small>Request timeout: {row.timeout_seconds}s</small>}{row.attempt_history?.map((attempt,index)=><div key={attempt.id} className="pm-dc-attempt"><strong>Attempt {index+1} · {attempt.error_code?(attempt.status==='completed'?'Review required':'Failed'):label(attempt.status)}</strong><small>{attempt.model} · {stamp(attempt.created_at)}</small>{attempt.completed_at&&<small>Ended: {stamp(attempt.completed_at)}</small>}{attempt.error_code&&<small className="pm-admin-error">{diagnostic(attempt.error_code,attempt.generation_diagnostics)}</small>}</div>)}</details>}
    </div>;
}
function Pill({value}:{value:string}) {const v=value.toLowerCase();return <span className={`pm-daily-state ${['published','beginner'].includes(v)?'is-success':['intermediate','awaiting publication','publication on hold','publication window ended','pending_review','pending_approval','review required','awaiting confirmation'].includes(v)?'is-amber':v==='advanced'?'is-purple':v==='failed'?'is-error':'is-info'}`}>{label(value)}</span>}
function Button({children,onClick,primary=false,disabled=false,type='button'}:{children:ReactNode;onClick?:()=>void;primary?:boolean;disabled?:boolean;type?:'button'|'submit'}) {return <button type={type} onClick={onClick} disabled={disabled} className={`pm-admin-button ${primary?'pm-admin-button-primary':''}`}>{children}</button>}
function Pager({page,name}:{page?:Page<unknown>|null;name?:string}) {return page && (page.prev_page_url || page.next_page_url) ? <nav className="pm-dc-actions pm-dc-actions-end" aria-label={name??'Pagination'}>{page.prev_page_url && <Link className="pm-admin-button" href={applicationUrl(page.prev_page_url)} preserveScroll aria-label={name?`Previous ${name}`:undefined}>Previous</Link>}{page.next_page_url && <Link className="pm-admin-button" href={applicationUrl(page.next_page_url)} preserveScroll aria-label={name?`Next ${name}`:undefined}>Next</Link>}</nav>:null}

function ChallengeTable({page, name, children}:{page:ChallengePage<unknown>;name:string;children:ReactNode}) {
    return <section className="pm-dc-list" aria-label={name}>
        <h3>{name}</h3>
        <div className="pm-ai-daily-table-wrap"><table><thead><tr>{['Challenge','Topic / level','Status','Activity (Dhaka)','Actions'].map(v=><th scope="col" key={v}>{v}</th>)}</tr></thead><tbody>{children}{!page.data.length&&<tr><td colSpan={5}>No challenges match this status.</td></tr>}</tbody></table></div>
        <div className="pm-dc-pagination"><span className="pm-dc-muted">{page.total ? `Showing ${page.from??0}–${page.to??0} of ${page.total} · Page ${page.current_page} of ${page.last_page}` : '0 challenges'}</span><LinkedPagination links={page.links} label={`${name} pagination`}/></div>
    </section>;
}
function TextField({name,title,value,onChange,error,area=false,type='text',min,max,rows=4,placeholder}:{name:string;title:string;value:string|number;onChange:(v:string)=>void;error?:string;area?:boolean;type?:string;min?:number;max?:number;rows?:number;placeholder?:string}) {return <Field id={name} label={title} error={error}>{area?<textarea id={name} value={value} onChange={e=>onChange(e.target.value)} rows={rows} placeholder={placeholder} aria-invalid={!!error}/>:<input id={name} type={type} value={value} min={min} max={max} onChange={e=>onChange(e.target.value)} aria-invalid={!!error}/>}</Field>}
function SectionHeading({title,description,action}:{title:string;description:string;action?:ReactNode}) {return <div className="pm-dc-section-heading"><div><h2>{title}</h2><p>{description}</p></div>{action}</div>}
function requestFailureMessage(response:{status:number;headers?:unknown}) {
    const headers=response.headers as {get?:(name:string)=>unknown;'retry-after'?:unknown}|undefined;
    const retry=headers?.get?.('Retry-After')??headers?.['retry-after'];
    return response.status===429?`Too many requests. Retry in ${retryAfterSeconds(retry==null?null:String(retry))} seconds.`:`Request failed (${response.status}). Please try again.`;
}
type RequestFailure = { onBefore: () => void; onHttpException: (response: { status: number; headers?: unknown }) => false; onNetworkError: () => false };
const WEEKDAYS:[number,string][]=[[7,'Sun'],[1,'Mon'],[2,'Tue'],[3,'Wed'],[4,'Thu'],[5,'Fri'],[6,'Sat']];
function Schedule({settings,rules,today,fail}:{settings:Settings;rules:Rules;today:string;fail:RequestFailure}) {
 // Older "Monday–Friday" and "Weekly" schedules open as the matching selected weekdays.
 const mode=settings.frequency==='daily'?'daily':settings.frequency==='dates'?'dates':'custom';
 const days=settings.frequency==='weekdays'?[1,2,3,4,5]:settings.frequency==='weekly'?[Number(settings.weekly_day)]:(rules.publish_days??[]);
 const form=useForm({tab:'schedule',enabled:settings.enabled,auto_publish:settings.auto_publish,frequency:mode,publish_days:days,publish_dates:rules.publish_dates??[],start_date:rules.start_date??'',generate_time:settings.generate_time,publish_time:settings.publish_time,expiry_hours:settings.expiry_hours});
 const [date,setDate]=useState('');
 const [simulated,setSimulated]=useState('');
 const errors=form.errors as Record<string,string|undefined>;
 const addDate=()=>{if(date&&date>=today&&!form.data.publish_dates.includes(date)&&form.data.publish_dates.length<60){form.setData('publish_dates',[...form.data.publish_dates,date].sort());setDate('');}};
 const toggleDay=(day:number)=>form.setData('publish_days',form.data.publish_days.includes(day)?form.data.publish_days.filter(d=>d!==day):[...form.data.publish_days,day].sort((a,b)=>a-b));
 const activeDays=Math.max(1,Math.ceil(form.data.expiry_hours/24));
 const upcoming:string[]=[];
 const now=new Date();
 for(let offset=0;offset<400&&upcoming.length<5;offset++){
    const day=new Date(Date.parse(`${today}T00:00:00Z`)+offset*86400000);
    const iso=day.toISOString().slice(0,10);
    if(form.data.start_date&&iso<form.data.start_date)continue;
    const allowed=form.data.frequency==='daily'||(form.data.frequency==='custom'&&form.data.publish_days.includes(day.getUTCDay()||7))||(form.data.frequency==='dates'&&form.data.publish_dates.includes(iso));
    if(allowed&&form.data.publish_time&&new Date(`${iso}T${form.data.publish_time}:00+06:00`)>now)upcoming.push(iso);
 }
 const incomplete=(form.data.frequency==='custom'&&!form.data.publish_days.length)||(form.data.frequency==='dates'&&!form.data.publish_dates.length);
 const format=(iso:string,options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',...options}).format(new Date(`${iso}T00:00:00Z`));
 const release=(iso:string)=>format(iso,{weekday:'short',day:'2-digit',month:'short'});
 const closes=(iso:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',day:'2-digit',month:'short'}).format(new Date(Date.parse(`${iso}T${form.data.publish_time}:00+06:00`)+form.data.expiry_hours*3600000));
 const clock=(time:string)=>new Intl.DateTimeFormat('en-US',{timeZone:'UTC',hour:'2-digit',minute:'2-digit'}).format(new Date(`2000-01-01T${time}:00Z`));
 const frequencyText=form.data.frequency==='daily'?'7 per week':form.data.frequency==='custom'?`${form.data.publish_days.length} per week`:`${form.data.publish_dates.length} chosen dates`;
 const recurring=form.data.frequency!=='dates';
 return <form className="pm-setup" onSubmit={e=>{e.preventDefault();form.put(applicationUrl(`${base}/settings`),{preserveScroll:true,...fail});}}>
  <div className="pm-setup-columns">
   <div className="pm-setup-stack">
    <section className="pm-setup-card">
     <div className="pm-setup-head"><h2>Publishing schedule</h2><Switch label="Automation" checked={form.data.enabled} onChange={v=>form.setData('enabled',v)}/></div>
     {errors.enabled&&<p role="alert" className="pm-admin-error">{errors.enabled}</p>}
     <fieldset><legend>Schedule type</legend><div className="pm-setup-radios">
      <label className={recurring?'is-on':''}><input type="radio" name="schedule-type" checked={recurring} onChange={()=>form.setData('frequency','custom')}/><span><strong>Recurring schedule</strong><small>Repeats every week</small></span></label>
      <label className={recurring?'':'is-on'}><input type="radio" name="schedule-type" checked={!recurring} onChange={()=>form.setData('frequency','dates')}/><span><strong>Specific dates</strong><small>Choose individual calendar dates</small></span></label>
     </div></fieldset>
     {recurring&&<div className="pm-setup-segment" role="group" aria-label="How often">
      <button type="button" aria-pressed={form.data.frequency==='daily'} onClick={()=>form.setData('frequency','daily')}>Every day</button>
      <button type="button" aria-pressed={form.data.frequency==='custom'} onClick={()=>form.setData('frequency','custom')}>Selected weekdays</button>
     </div>}
     {form.data.frequency==='custom'&&<fieldset><legend className="sr-only">Publishing days</legend><div className="pm-setup-days">{WEEKDAYS.map(([day,name])=><label key={day} className={form.data.publish_days.includes(day)?'is-on':''}><input type="checkbox" checked={form.data.publish_days.includes(day)} onChange={()=>toggleDay(day)}/>{name}</label>)}</div><p className="pm-setup-hint">{form.data.publish_days.length?`${form.data.publish_days.length} challenge${form.data.publish_days.length===1?'':'s'} per week`:'Select at least one day.'}</p>{errors.publish_days&&<p role="alert" className="pm-admin-error">{errors.publish_days}</p>}</fieldset>}
     {form.data.frequency==='dates'&&<fieldset><legend>Publishing dates</legend><div className="pm-setup-add"><input type="date" aria-label="Publishing date" min={today} value={date} onChange={e=>setDate(e.target.value)}/><Button onClick={addDate} disabled={!date}>Add date</Button></div><div className="pm-setup-chips">{form.data.publish_dates.map(value=><span key={value}>{format(value,{day:'2-digit',month:'short',year:'numeric'})}<button type="button" aria-label={`Remove ${value}`} onClick={()=>form.setData('publish_dates',form.data.publish_dates.filter(d=>d!==value))}>×</button></span>)}</div>{!form.data.publish_dates.length&&<p className="pm-setup-hint">Add at least one date.</p>}{errors.publish_dates&&<p role="alert" className="pm-admin-error">{errors.publish_dates}</p>}</fieldset>}
     <div className="pm-setup-pair">
      <label><span>Start date</span><input type="date" value={form.data.start_date} onChange={e=>form.setData('start_date',e.target.value)}/><small>{form.data.start_date?'Nothing publishes before this date.':'Leave empty to start now.'}</small></label>
      <label><span>Time zone</span><input type="text" value="Asia/Dhaka (UTC+06:00)" readOnly/></label>
     </div>
    </section>
    <section className="pm-setup-card">
     <div className="pm-setup-head"><h2>Generation &amp; publication</h2></div>
     <div className="pm-setup-pair">
      <TextField name="generate_time" title="Generate at" type="time" value={form.data.generate_time} onChange={v=>form.setData('generate_time',v)} error={form.errors.generate_time}/>
      <TextField name="publish_time" title="Publish at" type="time" value={form.data.publish_time} onChange={v=>form.setData('publish_time',v)} error={form.errors.publish_time}/>
      <AdminChoice id="release" label="Release rule" value={String(form.data.auto_publish)} options={choices([['false','Editor approval required'],['true','Automatic publication']])} onChange={v=>form.setData('auto_publish',v==='true')} error={form.errors.auto_publish}/>
      <label><span>Active for (days)</span><input type="number" min={1} max={7} value={activeDays} onChange={e=>form.setData('expiry_hours',Math.min(7,Math.max(1,Number(e.target.value)||1))*24)}/><small>Each challenge closes {form.data.expiry_hours%24===0?`${activeDays} day${activeDays===1?'':'s'}`:`${form.data.expiry_hours} hours`} after publication.</small>{errors.expiry_hours&&<small role="alert" className="pm-admin-error">{errors.expiry_hours}</small>}</label>
     </div>
     <p className="pm-setup-note">Overlapping challenges can remain active.</p>
    </section>
   </div>
   <div className="pm-setup-card">
    <div className="pm-setup-head"><h2>Upcoming releases</h2></div>
    <p className="pm-setup-hint">Bangladesh time</p>
    {upcoming.length?<table className="pm-setup-table"><thead><tr><th scope="col">Release date</th><th scope="col">Publish at</th><th scope="col">Closes on</th></tr></thead><tbody>{upcoming.map(iso=><tr key={iso} className={simulated===iso?'is-on':''}><td>{release(iso)}</td><td>{clock(form.data.publish_time)}</td><td>{closes(iso)}</td></tr>)}</tbody></table>:<p className="pm-setup-hint">No upcoming publishing day.</p>}
    <p className="pm-setup-hint">{frequencyText} · Active for {activeDays} day{activeDays===1?'':'s'}</p>
    <Button onClick={()=>setSimulated(upcoming[0]??'')} disabled={!upcoming.length}>Simulate next release</Button>
    {simulated&&upcoming.includes(simulated)&&<p className="pm-setup-note" role="status">{!form.data.enabled?'Automation is off, so nothing will publish on its own. When on: ':''}generates {release(simulated)} at {clock(form.data.generate_time)}, {form.data.auto_publish?'publishes':'publishes after editor approval'} at {clock(form.data.publish_time)}.</p>}
    {!form.data.auto_publish&&<Link className="pm-admin-button" href={applicationUrl(`${base}?section=challenges&status=pending_approval`)}>Review pending challenges</Link>}
   </div>
  </div>
  <div className="pm-setup-footer"><Button onClick={()=>{form.reset();setSimulated('');}} disabled={!form.isDirty||form.processing}>Cancel</Button><Button primary type="submit" disabled={form.processing||incomplete}>{form.processing?'Saving…':'Save schedule'}</Button></div>
 </form>;
}
// Starting point shown until an administrator saves their own template.
const DAILY_IMAGE_RULES:ImageRules={...defaultImageRules(['editorial','3d','flat']),composition:'focal',icons:'line',colors:['#5736d9','#17152d','#eee9ff','#ffffff'],avoid:['Faces','Busy backgrounds','Unrelated symbols']};
function ImageTemplate({rules,fail,coverConnection,coverSize,busy}:{rules:Rules;fail:RequestFailure;coverConnection?:string;coverSize?:string;busy?:boolean}) {
    const form=useForm({tab:'image',cover_enabled:rules.cover_enabled,cover_prompt:rules.cover_prompt??'',image_rules:rules.image_rules??DAILY_IMAGE_RULES});
    const errors=form.errors as Record<string,string|undefined>;
    return <form className="pm-setup" onSubmit={e=>{e.preventDefault();form.put(applicationUrl(`${base}/settings`),{preserveScroll:true,...fail});}}>
        <ImageRulesEditor id="daily-image" title="Image template" value={form.data.image_rules} onChange={v=>form.setData('image_rules',v)} instructions={form.data.cover_prompt} onInstructions={v=>form.setData('cover_prompt',v)} previewPath="/admin/ai/daily-challenge/workspace/image-preview" size={coverSize} error={Object.entries(errors).find(([key])=>key!=='tab')?.[1]}
            action={<Switch label="Generate cover images" checked={form.data.cover_enabled} onChange={v=>form.setData('cover_enabled',v)}/>}
            notice={<p>Image connection: {coverConnection??'Not configured'} · <Link href={applicationUrl(`${base}?section=setup&tab=ai`)}>Manage</Link>{!rules.image_rules&&' · Applies after you save'}</p>}/>
        <div className="pm-setup-footer"><Button onClick={()=>form.reset()} disabled={!form.isDirty||form.processing}>Cancel</Button><Button primary type="submit" disabled={form.processing||busy}>{form.processing?'Saving…':'Save template'}</Button></div>
    </form>;
}
function Topics({rules,busy,fail,coverConnection,coverSize}:{rules:Rules;busy:boolean;fail:RequestFailure;coverConnection?:string;coverSize?:string}) {
    const [contentTab,setContentTab]=useState<'topics'|'template'|'image'|'assessment'>('topics');
    const form=useForm({tab:'content',topics:rules.topics,keywords:rules.keywords,cooldown:rules.cooldown,similarity:rules.similarity,beginner:rules.beginner,intermediate:rules.intermediate,advanced:rules.advanced,tone:rules.tone,guidance:rules.guidance});
    const template=useForm({tab:'template',tags:rules.tags,title:rules.title,situation:rules.situation,question:rules.question,takeaway:rules.takeaway,facts:rules.facts,tag_instruction:rules.tag_instruction});
    const assessment=useForm({tab:'assessment',criteria:rules.criteria,fixed_rubric:rules.fixed_rubric??[]});
    const rubricTotal=assessment.data.fixed_rubric.reduce((sum,c)=>sum+c.max_points,0);
    const rubricValid=assessment.data.fixed_rubric.length===0||(assessment.data.fixed_rubric.length>=2&&assessment.data.fixed_rubric.length<=5&&rubricTotal===10&&assessment.data.fixed_rubric.every(c=>c.description.trim()&&c.max_points>=1&&Number.isInteger(c.max_points)));
    const updateCriterion=(i:number,patch:Partial<RubricCriterion>)=>assessment.setData('fixed_rubric',assessment.data.fixed_rubric.map((c,j)=>i===j?{...c,...patch}:c));
    const numeric=(key:'cooldown'|'similarity'|'beginner'|'intermediate'|'advanced',title:string,max:number,min=0)=><TextField name={key} title={title} value={form.data[key]} type="number" min={min} max={max} onChange={v=>form.setData(key,Number(v))} error={form.errors[key]}/>;
    const fields:[keyof Omit<typeof template.data,'tab'|'tags'>,string][]=[['title','Title'],['situation','Scenario description'],['question','Decision question'],['takeaway','Key takeaway'],['facts','Key facts'],['tag_instruction','Tags']];
    const total=form.data.beginner+form.data.intermediate+form.data.advanced;
    return <>
        <SectionHeading title="Topics & content" description="Choose what AI writes and how frequently the same topic can return."/>
        <nav className="pm-dc-tabs pm-dc-subtabs" aria-label="Content settings">
            <button type="button" className={contentTab==='topics'?'is-active':''} aria-pressed={contentTab==='topics'} onClick={()=>setContentTab('topics')} disabled={form.processing||template.processing||assessment.processing}>Topic rotation &amp; keywords{form.isDirty?' •':''}</button>
            <button type="button" className={contentTab==='template'?'is-active':''} aria-pressed={contentTab==='template'} onClick={()=>setContentTab('template')} disabled={form.processing||template.processing||assessment.processing}>Content template{template.isDirty?' •':''}</button>
            <button type="button" className={contentTab==='image'?'is-active':''} aria-pressed={contentTab==='image'} onClick={()=>setContentTab('image')} disabled={form.processing||template.processing||assessment.processing}>Image template</button>
            <button type="button" className={contentTab==='assessment'?'is-active':''} aria-pressed={contentTab==='assessment'} onClick={()=>setContentTab('assessment')} disabled={form.processing||template.processing||assessment.processing}>Assessment criteria{assessment.isDirty?' •':''}</button>
        </nav>
        <div className="pm-dc-stack pm-dc-content-tabs">
            {/* Kept mounted so unsaved choices survive a switch between tabs. */}
            <div hidden={contentTab!=='image'}><ImageTemplate rules={rules} fail={fail} coverConnection={coverConnection} coverSize={coverSize} busy={busy}/></div>
            {contentTab==='topics'&&<Panel title="Topic rotation & keywords">
                <form className="pm-dc-form" onSubmit={e=>{e.preventDefault();form.put(applicationUrl(`${base}/settings`),{preserveScroll:true,...fail});}}>
                    <TextField name="keywords" title="Keywords · optional, comma-separated" area rows={3} value={form.data.keywords} placeholder="Stakeholder communication, risk mitigation" onChange={v=>form.setData('keywords',v)} error={form.errors.keywords}/>
                    <p className="pm-dc-muted">Keywords cannot repeat during cooldown.</p>
                    <TextField name="topics" title="Enabled topics · one per line" area value={form.data.topics} placeholder={'Supplier management\nTeam leadership\nRisk management'} onChange={v=>form.setData('topics',v)} error={form.errors.topics}/>
                    <div className="pm-admin-field-grid">{numeric('cooldown','Topic cooldown (days)',30)}{numeric('similarity','Similarity review threshold (%)',100,50)}</div>
                    <p className="pm-dc-muted">Generation waits if all topics are in cooldown.</p>
                    <h3>Difficulty mix</h3>
                    <div className="pm-dc-mix">{numeric('beginner','Beginner (%)',100)}{numeric('intermediate','Intermediate (%)',100)}{numeric('advanced','Advanced (%)',100)}</div>
                    <p className={total===100?'pm-dc-muted':'pm-admin-error'} aria-live="polite">Total: {total}%{total!==100?' · Must equal 100%.':''}</p>
                    <TextField name="tone" title="Language and tone" area value={form.data.tone} onChange={v=>form.setData('tone',v)} error={form.errors.tone}/>
                    <TextField name="guidance" title="Scenario guidance" area value={form.data.guidance} onChange={v=>form.setData('guidance',v)} error={form.errors.guidance}/>
                    <div className="pm-dc-form-end"><Button primary type="submit" disabled={form.processing||busy||total!==100}>{form.processing?'Saving…':'Save content rules'}</Button></div>
                </form>
            </Panel>}
            {contentTab==='assessment'&&<Panel title="Assessment criteria">
                <form className="pm-dc-form" onSubmit={e=>{e.preventDefault();assessment.put(applicationUrl(`${base}/settings`),{preserveScroll:true,...fail});}}>
                    <TextField name="assessment-instructions" title="Assessment instructions" area rows={4} value={assessment.data.criteria} onChange={v=>assessment.setData('criteria',v)} error={assessment.errors.criteria}/>
                    <h3>Fixed assessment rubric (optional)</h3>
                    <p className="pm-dc-muted">Leave empty for scenario-specific AI criteria. Add fixed criteria to use the same descriptions and points in every new challenge.</p>
                    {assessment.data.fixed_rubric.map((c,i)=><div key={c.key} className="pm-dc-criterion"><TextField name={`assessment-${i}`} title={`Criterion ${i+1}`} area rows={2} value={c.description} onChange={v=>updateCriterion(i,{description:v})}/><TextField name={`assessment-points-${i}`} title="Points" type="number" min={1} max={10} value={c.max_points} onChange={v=>updateCriterion(i,{max_points:Number(v)})}/><button type="button" className="pm-admin-button pm-dc-remove" aria-label={`Remove criterion ${i+1}`} onClick={()=>assessment.setData('fixed_rubric',assessment.data.fixed_rubric.filter((_,j)=>i!==j))}><Trash2 size={16}/></button></div>)}
                    {Object.entries(assessment.errors).filter(([key])=>key.startsWith('fixed_rubric')).map(([key,message])=><p key={key} className="pm-admin-error" role="alert">{String(message)}</p>)}
                    <div className="pm-dc-actions pm-dc-actions-end"><span className={rubricValid?'pm-dc-muted':'pm-admin-error'}>{assessment.data.fixed_rubric.length?`Total: ${rubricTotal} / 10`:'Scenario-specific criteria enabled'}</span><Button disabled={assessment.data.fixed_rubric.length>=5||assessment.processing} onClick={()=>assessment.setData('fixed_rubric',[...assessment.data.fixed_rubric,{key:`criterion_${Date.now()}_${assessment.data.fixed_rubric.length}`,description:'',max_points:1}])}><Plus size={16}/> Add criterion</Button></div>
                    <div className="pm-dc-form-end pm-dc-actions pm-dc-actions-end"><Button primary type="submit" disabled={!rubricValid||assessment.processing||busy}>{assessment.processing?'Saving…':'Save assessment criteria'}</Button></div>
                </form>
            </Panel>}
            {contentTab==='template'&&<div className="pm-dc-stack pm-dc-template-rail">
                <Panel title="Generation template">
                    <form className="pm-dc-form" onSubmit={e=>{e.preventDefault();template.put(applicationUrl(`${base}/settings`),{preserveScroll:true,...fail});}}>
                        <p className="pm-dc-muted">Instructions for each generated field.</p>
                        <TextField name="tags" title="Approved tags · comma-separated" area rows={2} value={template.data.tags} onChange={v=>template.setData('tags',v)} error={template.errors.tags}/>
                        <div className="pm-dc-template-grid">{fields.map(([key,title])=><TextField key={key} name={`template-${key}`} title={title} area rows={3} value={template.data[key]} onChange={v=>template.setData(key,v)} error={template.errors[key]}/>)}</div>

                        <div className="pm-dc-form-end pm-dc-actions pm-dc-actions-end"><Button primary type="submit" disabled={template.processing||busy}>{template.processing?'Saving…':'Save template'}</Button></div>

                        
                    </form>
                </Panel>
            </div>}
        </div>
    </>;
}
function AiSetup({rules,settings,connection,reviewConnection,timeout,fail,coverModel,coverConnection}:{coverModel:string;coverConnection?:string;rules:Rules;settings:Settings;connection?:WorkspaceConnection;reviewConnection?:WorkspaceConnection;timeout?:number;fail:RequestFailure}) {
    const form=useForm({tab:'ai',timeout:rules.timeout??timeout??25,retries:rules.retries,fallback:rules.fallback,notify:rules.notify});
    const reviewForm=useForm({tab:"review",auto_review:settings.auto_review,max_reviews_per_user_daily:settings.max_reviews_per_user_daily});
    const [simulation,setSimulation]=useState<number|null>(null);
    useEffect(()=>{
        if(simulation===null||simulation<=0)return;
        const timer=window.setTimeout(()=>setSimulation(s=>s===null?null:Math.max(0,s-1)),1000);
        return ()=>window.clearTimeout(timer);
    },[simulation]);
    return <>
        <SectionHeading title="AI & fallback" description="Manage generation and fallback settings." action={<Link className="pm-admin-button" href={applicationUrl(`${base}?section=challenges&status=backup`)}>Open backup pool</Link>}/>
        <div className="pm-dc-stack">
            <ConnectionPanel inline feature="daily-challenge" dailyOperation="scenario_generate" connection={connection??{model:null,configured:false,connected:false,checked_at:null,message:"No saved connection",code:"PROVIDER_NOT_CONFIGURED"}}/>
            <ConnectionPanel inline feature="daily-challenge" dailyOperation="daily_challenge_review" connection={reviewConnection??{model:null,configured:false,connected:false,checked_at:null,message:"No saved review connection",code:"PROVIDER_NOT_CONFIGURED"}}>
                <form className="pm-dc-form" onSubmit={e=>{e.preventDefault();reviewForm.put(applicationUrl(`${base}/settings`),{preserveScroll:true,...fail});}}>
                    <RequestAllowanceShortcut note="Member request allowances apply alongside the Daily Challenge answer-review settings."/>
                    <p className="pm-dc-muted">Evaluate top-level member answers using the published challenge rubric. Discussion replies are not scored. This connection is independent of generation and images.</p>
                    <CheckField checked={reviewForm.data.auto_review} onChange={v=>reviewForm.setData('auto_review',v)}>Automatically review answers</CheckField>
                    <div className="pm-admin-field-grid"><TextField name="review_limit" title="Daily answer reviews per member" type="number" min={1} max={50} value={reviewForm.data.max_reviews_per_user_daily} onChange={v=>reviewForm.setData('max_reviews_per_user_daily',Number(v))} error={reviewForm.errors.max_reviews_per_user_daily}/></div>
                    {reviewForm.errors.auto_review&&<p className="pm-admin-error">{reviewForm.errors.auto_review}</p>}
                    <div className="pm-dc-actions pm-dc-actions-end"><Link className="pm-admin-button" href={applicationUrl(`${base}?section=setup&tab=history&history_view=reviews`)}>Answer review history</Link><Button primary type="submit" disabled={reviewForm.processing}>{reviewForm.processing?'Saving…':'Save review settings'}</Button></div>
                </form>
            </ConnectionPanel>
            <EditorialImageConnectionPicker onSaved={()=>router.reload({only:['coverConnection','coverModel']})}/>
            <Panel title="Generation settings">
                <form className="pm-dc-form" onSubmit={e=>{e.preventDefault();form.put(applicationUrl(`${base}/settings`),{preserveScroll:true,...fail});}}>
                    <p className="pm-admin-hint">Image model: {coverModel}. Connection: {coverConnection??'Not configured'}. Cover style and rules are under Topics &amp; content → Image template.</p>
                    <SettingsDisclosure title="Advanced fallback settings" hasError={!!(form.errors.timeout||form.errors.retries||form.errors.fallback||form.errors.notify)}>
                    <div className="pm-admin-field-grid">
                        <div className="pm-dc-form"><TextField name="timeout" title="Timeout (seconds)" type="number" min={8} max={45} value={form.data.timeout} onChange={v=>form.setData('timeout',Number(v))} error={form.errors.timeout}/><input aria-label="Request timeout in seconds" type="range" min={8} max={45} step={1} value={form.data.timeout} onChange={e=>form.setData('timeout',Number(e.target.value))}/></div>
                        <TextField name="retries" title="Automatic retries" type="number" min={0} max={5} value={form.data.retries} onChange={v=>form.setData('retries',Number(v))} error={form.errors.retries}/>
                        <AdminChoice id="fallback" label="When retries are exhausted" value={form.data.fallback} options={choices([['backup','Use approved backup'],['hold','Hold publication']])} onChange={v=>form.setData('fallback',v)} error={form.errors.fallback}/>
                        <AdminChoice id="notify" label="Notify" value={form.data.notify} options={choices([['Editorial team','Editorial team'],['Disabled','Disabled']])} onChange={v=>form.setData('notify',v)} error={form.errors.notify}/>
                    </div>
                    <div className="pm-dc-actions">
                        <Button disabled={simulation!==null&&simulation>0} onClick={()=>setSimulation(Math.min(45,Math.max(8,form.data.timeout)))}>Simulate timeout</Button>
                    </div>
                    {simulation!==null&&<div className="pm-admin-notice"><strong>{simulation>0?`Simulated timeout: ${duration(simulation)}`:"Simulated timeout reached"}</strong><p>No API request submitted.</p><Button onClick={()=>setSimulation(null)}>Reset</Button></div>}
                    </SettingsDisclosure>
                    <div className="pm-dc-actions"><Button primary type="submit" disabled={form.processing}>{form.processing?'Saving…':'Save settings'}</Button></div>
                </form>
            </Panel>

        </div>
    </>;
}
function History({runs,reviews,audit,publications,view='runs',runStatus='all'}:{runs?:Page<Run>;reviews?:Page<ReviewRun>;audit?:Page<Audit>;publications?:Props['publications'];view?:HistoryView;runStatus?:string}) {
    const sections:[HistoryView,string][]=[['runs','Generation runs'],['reviews','Answer reviews'],['publications','Publication history'],['audit','Admin activity']];
    const runTitle=(r:Run)=>r.subject_type==='feature_connection_test'?'Connection test':r.slot_key?.startsWith('daily-test:')?'Test generation':r.slot_key?.startsWith('daily-backup:')?'Backup generation':'Scheduled generation';
    return <>
        <SectionHeading title="Run history" description="Generation attempts, publications and administrator activity." action={<Button onClick={()=>router.reload()}>Refresh</Button>}/>
        <nav className="pm-dc-tabs pm-dc-subtabs" aria-label="Run history sections">{sections.map(([key,title])=><Link key={key} href={applicationUrl(`${base}?section=setup&tab=history&history_view=${key}`)} preserveScroll className={view===key?'is-active':''} aria-current={view===key?'page':undefined}>{title}</Link>)}</nav>
        {view==='runs'&&<Panel title="Generation runs">
            <div className="pm-dc-history-filter"><AdminChoice id="history-status" label="Status" value={runStatus} options={choices([['all','All statuses'],['completed','Completed'],['failed','Failed'],['queued','Queued'],['running','Running'],['provider_status_unknown','Awaiting confirmation']])} onChange={value=>router.get(applicationUrl(base),{section:'setup',tab:'history',history_view:'runs',run_status:value},{preserveScroll:true})}/></div>
            {runs?.data.length?runs.data.map(r=><article className="pm-dc-history-card" key={r.id}><div className="pm-dc-history-flex"><div><strong>{runTitle(r)}</strong><small className="pm-dc-muted">Request #{r.id}{r.subject_type==='editorial_draft'&&r.subject_id?` · Draft #${r.subject_id}`:''}{r.slot_key?.startsWith('daily-scenario:')?` · ${fmt(r.slot_key.slice(15))}`:''}</small></div><Pill value={r.status==='completed'&&r.error_code?'Review required':r.status}/></div><div className="pm-dc-history-meta"><div><small>Model</small><span>{r.model||'—'}</span></div><div><small>Submitted</small><span>{stamp(r.created_at)}</span></div><div><small>{r.completed_at?'Ended':'Last updated'}</small><span>{stamp(r.completed_at??r.updated_at)}</span></div></div>{r.error_code&&<p className="pm-dc-history-error">{diagnostic(r.error_code,r.generation_diagnostics)}</p>}{r.request_status&&<small className="pm-dc-muted">Current draft: {label(r.request_status)}</small>}</article>):<p className="pm-dc-empty">No generation runs match this filter.</p>}
            <Pager page={runs} name="Generation runs"/>
        </Panel>}
        {view==='reviews'&&<Panel title="Answer reviews">
            {reviews?.data.length?reviews.data.map(r=><article className="pm-dc-history-card" key={`review-${r.id}`}><div className="pm-dc-history-flex"><div><strong>{r.title}</strong><small className="pm-dc-muted">Response #{r.id} · {stamp(r.created_at)}</small>{r.request_id&&<small className="pm-dc-muted">Request #{r.request_id} · {r.model} · {label(r.request_status??'unknown')}</small>}</div><Pill value={r.ai_review_status??'Not queued'}/></div>{r.ai_score!==null?<strong>Score: {r.ai_score}/10</strong>:r.ai_review_error_code?<p className="pm-dc-history-error">{diagnostic(r.ai_review_error_code)} ({r.ai_review_error_code})</p>:r.ai_review_status==='failed'?<p className="pm-dc-muted">Historical failure: see AI usage or worker logs.</p>:null}</article>):<p className="pm-dc-empty">No answer reviews on this page.</p>}
            <Pager page={reviews} name="Answer reviews"/>
        </Panel>}
        {view==='publications'&&<Panel title="Publication history">
            {publications?.data.length?publications.data.map(r=><article className="pm-dc-history-card" key={`publication-${r.id}`}><div className="pm-dc-history-flex"><div><strong>{r.title}</strong><small className="pm-dc-muted">Challenge #{r.id} · {fmt(r.daily_slot)}</small></div><Pill value={r.status}/></div><small>Published: {r.published_at?stamp(r.published_at):'—'}</small></article>):<p className="pm-dc-empty">No publications on this page.</p>}
            <Pager page={publications} name="Publication history"/>
        </Panel>}
        {view==='audit'&&<Panel title="Admin activity">
            {audit?.data.length?audit.data.map(a=><article className="pm-dc-history-card" key={a.id}><div className="pm-dc-history-flex"><strong>{a.reason||'Settings updated'}</strong><small className="pm-dc-muted">{stamp(a.created_at)}</small></div><small>{a.name??'System'}</small><details className="pm-dc-activity-details"><summary>Technical details</summary><small>{a.action}</small></details></article>):<p className="pm-dc-empty">No administrator activity on this page.</p>}
            <Pager page={audit} name="Admin activity"/>
        </Panel>}
    </>;
}
type ReviewAction = (method:'post'|'put',url:string,data?:Record<string,any>,close?:boolean)=>void;
function DailyDraftReview({row,rules,settings,now,busy,error,perform,retryDraft,onBack,onRefresh}:{row:Draft;rules:Rules;settings:Settings;now:number;busy:boolean;error:string;perform:ReviewAction;retryDraft:(row:Draft,close?:boolean)=>void;onBack:()=>void;onRefresh:()=>void}) {
    const initial:Content={...(row.review_content??blank()),rubric_criteria:rules.fixed_rubric?.length?rules.fixed_rubric:(row.review_content?.rubric_criteria??[])};
    const [content,setContent]=useState<Content>(initial);
    const [editing,setEditing]=useState(!row.has_payload);
    const [coverUnavailable,setCoverUnavailable]=useState(false);
    const dirty=JSON.stringify(content)!==JSON.stringify(initial);
    const editable=['pending_review','scheduled','approved'].includes(row.status);
    // Keeps progress, tokens and cost current while AI works on this draft. Stops as soon as something is edited, so edits are never replaced.
    const working=['queued','running'].includes(row.request_status??'')||['queued','running'].includes(row.cover_status??'');
    useEffect(()=>{
        if(!working||dirty||busy)return;
        const timer=window.setInterval(()=>{if(!document.hidden)router.reload({showProgress:false,only:['drafts','serverNow']});},4000);
        return ()=>window.clearInterval(timer);
    },[working,dirty,busy]);
    const coverBusy=['queued','running','unknown'].includes(row.cover_status??'');
    const rubricTotal=content.rubric_criteria.reduce((sum,c)=>sum+c.max_points,0);
    const canSave=editable&&!coverBusy&&content.rubric_criteria.length>0&&rubricTotal===10&&(row.status!=='approved'||JSON.stringify(content)!==JSON.stringify(row.review_content));
    const canCover=rules.cover_enabled&&row.has_payload&&(row.status==='approved'||(row.slot_key.startsWith('daily-scenario:')&&['scheduled','pending_review'].includes(row.status)))&&!row.cover_ready&&(!row.cover_status||row.cover_status==='failed');
    const field=(key:'title'|'summary'|'situation'|'learner_prompt'|'focus',title:string,area=false)=><TextField name={`review-${key}`} title={title} area={area} value={content[key]} onChange={v=>setContent(old=>({...old,[key]:v}))}/>;
    const leave=()=>{if(!dirty||window.confirm('Discard unsaved draft changes?'))onBack();};
    const refresh=()=>{if(dirty&&!window.confirm('Discard unsaved draft changes and refresh?'))return;setContent(initial);setEditing(!row.has_payload);setCoverUnavailable(false);onRefresh();};
    const saveDraft=()=>perform('put',`${base}/drafts/${row.id}`,{approve:true,content:{...content,known_facts:content.known_facts.map(v=>v.trim()).filter(Boolean),topics:content.topics.map(v=>v.trim()).filter(Boolean)}},true);
    return <section className="pm-insight-review-page pm-dc-stack pm-dc-draft-review">
        <div className="pm-dc-section-heading">
            <div><button type="button" className="pm-admin-button" disabled={busy} onClick={leave}><ArrowLeft size={16}/> Back to challenges</button><h2>{['pending_review','scheduled'].includes(row.status)&&row.has_payload?'Review Pending AI Daily Challenge Draft':'Daily Challenge Draft Details'}</h2><p>Draft #{row.id}</p></div>
            <Button disabled={busy} onClick={refresh}>Refresh details</Button>
        </div>
        <div className="pm-admin-panel pm-insight-review-body pm-dc-stack">
            {error&&<p className="pm-admin-notice pm-admin-notice-error" role="alert">{error}</p>}
            {working?<GenerationProgress title={['queued','running'].includes(row.request_status??'')?'Generating challenge':'Generating cover image'} queued={row.request_status==='queued'||row.cover_status==='queued'} usage={row.usage}/>:<GenerationUsage usage={row.usage}/>}
            <section className="pm-admin-panel pm-insight-review-heading">
                <strong>{row.review_content?.title||row.title||`Draft #${row.id}`}</strong>
                <div className="pm-dc-actions"><Pill value={draftStatus(row,now,settings)}/><small>{row.created_by_ai?'AI generated':'Manual draft'} · #{row.id}</small></div>
                {row.error_code&&<p className="pm-admin-hint">{diagnostic(row.error_code,row.generation_diagnostics)}</p>}
            </section>
            {row.has_payload&&<section className="pm-dc-stack"><h3>Content Preview</h3><div className="pm-admin-panel pm-insight-preview-content">
                {row.cover_ready&&!coverUnavailable?<img className="pm-insight-draft-cover" src={applicationUrl(`${base}/drafts/${row.id}/cover-preview`)} alt="Daily Challenge draft cover" onError={()=>setCoverUnavailable(true)}/>:<div className="pm-insight-preview-placeholder" role="status">{coverUnavailable?'Cover unavailable':row.cover_status==='unknown'?'Awaiting cover confirmation':coverBusy?'Preparing cover':rules.cover_enabled?'No cover generated':'Cover generation disabled'}</div>}
                <div className="pm-insight-preview-text"><strong>{content.title}</strong><p className="pm-admin-hint">{content.focus} · {content.difficulty}</p><p>{content.summary}</p><p className="pm-admin-hint">Cover: {row.cover_status?label(row.cover_status):'Not generated'}{row.cover_error_code?` · ${diagnostic(row.cover_error_code)}`:''}</p></div>
            </div></section>}
            {row.has_payload&&!editing&&<section className="pm-insight-body-preview pm-dc-stack"><h3>Challenge body</h3><div className="pm-insight-article-text">
                <h4>The situation</h4><p className="pm-insight-plain-text">{content.situation}</p>
                <h4>Key facts</h4><ul>{content.known_facts.map((fact,i)=><li key={i}>{fact}</li>)}</ul>
                <h4>Your decision</h4><p className="pm-insight-plain-text">{content.learner_prompt}</p>
                <h4>Key takeaway</h4><p className="pm-insight-plain-text">{content.summary}</p>
                {content.topics.length>0&&<p className="pm-admin-hint">Tags: {content.topics.join(', ')}</p>}
            </div></section>}
            {editable&&editing&&<fieldset disabled={busy||coverBusy} className="pm-dc-form pm-insight-edit-fields"><legend>Edit draft</legend>
                {field('title','Title')}{field('focus','Topic')}
                <AdminChoice id="review-level" disabled={busy||coverBusy} label="Difficulty" value={content.difficulty} options={choices([['Beginner','Beginner'],['Intermediate','Intermediate'],['Advanced','Advanced'],...(!['Beginner','Intermediate','Advanced'].includes(content.difficulty)?[[content.difficulty,content.difficulty] as [string,string]]:[])])} onChange={v=>setContent(old=>({...old,difficulty:v}))}/>
                {field('situation','Scenario description',true)}{field('learner_prompt','Decision question',true)}{field('summary','Key takeaway',true)}
                <TextField name="review-facts" title="Key facts · one per line" area value={content.known_facts.join('\n')} onChange={v=>setContent(old=>({...old,known_facts:v.split('\n')}))}/>
                <TextField name="review-tags" title="Tags · comma-separated" value={content.topics.join(',')} onChange={v=>setContent(old=>({...old,topics:v.split(',')}))}/>
            </fieldset>}
            {(row.has_payload||editable)&&<section className="pm-insight-body-preview pm-dc-stack"><h3>Assessment criteria · {rubricTotal}/10 points</h3>
                {content.rubric_criteria.length?<div className="pm-insight-article-text">{content.rubric_criteria.map(c=><div key={c.key}><h4>{c.key.replaceAll('_',' ')} ({c.max_points} points)</h4><p>{c.description}</p></div>)}</div>:<p className="pm-admin-error">No assessment rubric is available. Generate valid criteria before approval.</p>}
                {!!rules.fixed_rubric?.length&&<small className="pm-admin-hint">Saving this draft applies the current fixed assessment rubric.</small>}
            </section>}
            {!row.has_payload&&!editable&&<p className="pm-admin-hint">{row.request_status==='provider_status_unknown'?'Provider outcome is uncertain. Reconcile the request before retrying.':'No generated content is available yet.'}</p>}
            <section className="pm-insight-publishing pm-dc-stack"><h3>Publishing & Scheduling</h3>
                <p>{row.publication_at?`Scheduled publication: ${stamp(row.publication_at)} (Dhaka)`:'Manual release after approval'}</p>
                <p className="pm-admin-hint">Audience: Daily Challenge readers. Existing approval, cover and publication rules apply.</p>
                <PublicationCountdown row={row} now={now}/>
                {editable&&row.status!=='approved'&&<p className="pm-admin-hint">Save and approve the draft before release. {rules.cover_enabled?'The required cover must be ready before publication.':''}</p>}
            </section>
            <details className="pm-admin-panel pm-feature-disclosure"><summary>Generation activity</summary><div className="pm-feature-disclosure-body"><DraftActivity row={row} now={now}/></div></details>
        </div>
        <div className="pm-insight-sticky-actions pm-dc-actions pm-dc-actions-end">
            <Button disabled={busy} onClick={leave}>Cancel</Button>
            {editable&&row.has_payload&&!editing&&<Button disabled={busy||coverBusy} onClick={()=>setEditing(true)}><Pencil size={16}/> Edit draft</Button>}
            {canCover&&<Button disabled={busy||dirty} onClick={()=>perform('post',`${base}/drafts/${row.id}/cover`,{retry:row.cover_status==='failed'})}>{row.cover_status==='failed'?'Retry image':'Generate cover'}</Button>}
            {row.can_retry&&<Button primary disabled={busy||dirty||remaining(row.retry_at,now)>0} onClick={()=>retryDraft(row,true)}><RefreshCw size={16}/> {remaining(row.retry_at,now)>0?`Retry in ${duration(remaining(row.retry_at,now))}`:'Retry draft'}</Button>}
            {editable&&<Button primary disabled={busy||!canSave} onClick={saveDraft}>{busy?'Saving…':row.status==='approved'?'Save changes':'Save & approve'}</Button>}
        </div>
    </section>;
}

export default function DailyChallenge(props:Props) {
 const {section,tab,settings,rules,today,notice}=props;
 const {can}=useAdminAccess();
 const challengeList=props.challengeList??'drafts';
 const reviewId=props.reviewDraftId;
 const reviewRow=reviewId?props.drafts?.data.find(row=>row.id===reviewId):undefined;
 const reviewListPath=()=>`${base}?section=challenges&list=${challengeList}&status=${encodeURIComponent(props.status??'all')}&draft_page=${props.reviewReturnPage??props.drafts?.current_page??1}`;
 const backToList=()=>router.get(applicationUrl(reviewListPath()));
 const [dialogOpen,setDialogOpen]=useState(false);
 const [testSubmitting,setTestSubmitting]=useState(false);
 const [testNotice,setTestNotice]=useState('');
 // Keep the same idempotency key when a transport error leaves admission uncertain.
 const testKey=useRef<string|null>(null);
 const [manualOpen,setManualOpen]=useState(false);const [manualKey,setManualKey]=useState('');const [busy,setBusy]=useState(false);const actionLock=useRef(false);const [error,setError]=useState('');const [published,setPublished]=useState<Published|null>(null);const [content,setContent]=useState<Content>(blank);const [expiry,setExpiry]=useState('');const dialog=useRef<HTMLDialogElement>(null);
 const dialogBody=useRef<HTMLDivElement>(null);
 const [now,setNow]=useState(()=>Date.parse(props.serverNow));
 useEffect(()=>{
    if(section!=='challenges')return;
    const start=performance.now(), server=Date.parse(props.serverNow);
    const tick=()=>setNow(server+performance.now()-start);
    tick();
    const timer=window.setInterval(tick,1000);
    return ()=>window.clearInterval(timer);
 },[section,props.serverNow]);
 const pollInFlight=useRef(false);
 const [pollError,setPollError]=useState(false);
 const nearPublication=challengeList==='drafts'&&!!props.drafts?.data.some(row=>row.publication_at&&row.slot_key.startsWith('daily-scenario:')&&['scheduled','approved'].includes(row.status)&&!row.publication_block&&Date.parse(row.publication_at)-now<=10000&&now-Date.parse(row.publication_at)<120000);
 const activeGeneration=challengeList==='published'?!!props.published?.data.some(row=>['queued','running'].includes(row.cover_status??'')):!!props.drafts?.data.some(row=>['queued','running'].includes(row.request_status??'')||['queued','running'].includes(row.cover_status??''));
 const pollDelay=nearPublication?3000:activeGeneration?2000:15000;
 useEffect(()=>{
    if(section!=='challenges'||reviewId||dialogOpen||busy)return;
    const refresh=()=>{
        if(document.hidden||actionLock.current||pollInFlight.current)return;
        pollInFlight.current=true;
        router.reload({showProgress:false,only:challengeList==='published'?['published','serverNow','nextGenerationAt','settings','rules','today']:['drafts','serverNow','nextGenerationAt','settings','rules','today'],onSuccess:()=>setPollError(false),onHttpException:()=>{setPollError(true);return false;},onNetworkError:()=>{setPollError(true);return false;},onFinish:()=>{pollInFlight.current=false;}});
    };
    const timer=window.setInterval(refresh,pollDelay);
    const onVisible=()=>{if(!document.hidden)refresh();};
    document.addEventListener('visibilitychange',onVisible);
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',onVisible);};
 },[section,challengeList,pollDelay,dialogOpen,busy,reviewId]);
 useEffect(()=>{if(dialogOpen&&dialog.current&&!dialog.current.open){dialog.current.showModal();dialog.current.querySelector<HTMLButtonElement>('.pm-dc-dialog-close')?.focus({preventScroll:true});if(dialogBody.current)dialogBody.current.scrollTop=0;}},[dialogOpen]);
 useEffect(()=>{if(dialogOpen&&error&&dialogBody.current)dialogBody.current.scrollTop=0;},[dialogOpen,error]);
 const title=section==='setup'?'Challenge setup':'Challenges';const description=section==='setup'?'Manage when challenges are generated, published and closed.':'Create manual challenges, review generated drafts and release approved content.';
 // Link navigation and pagination use Inertia's global event; scope this listener to this page.
 useEffect(()=>router.on('httpException',event=>{if(event.detail.response.status===429){event.preventDefault();setError(requestFailureMessage(event.detail.response));}}),[]);
 const fail:RequestFailure={onBefore:()=>setError(''),onHttpException:response=>{setError(requestFailureMessage(response));return false;},onNetworkError:()=>{setError('Connection failed. Please try again.');return false;}};
 const perform=(method:'post'|'put'|'delete',url:string,data:Record<string,any>={},close=false)=>{if(actionLock.current)return;actionLock.current=true;setError('');setBusy(true);router.visit(applicationUrl(url),{method,data,preserveScroll:true,...fail,onError:e=>setError(Object.values(e).join(' · ')),onFinish:()=>{actionLock.current=false;setBusy(false);},onSuccess:()=>{if(close){if(reviewId)backToList();else dialog.current?.close();}}});};
 const create=()=>{if(actionLock.current)return;setError('');setPublished(null);setContent(blank());setManualKey(typeof crypto.randomUUID==='function'?crypto.randomUUID(): '10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(Number(c)^crypto.getRandomValues(new Uint8Array(1))[0]&15>>Number(c)/4).toString(16)));setManualOpen(true);setDialogOpen(true);};
 const generateTest=async()=>{
    if(actionLock.current)return;
    actionLock.current=true;setBusy(true);setTestSubmitting(true);setError('');setTestNotice('');
    try {
        testKey.current??=typeof crypto.randomUUID==='function'?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(Number(c)^crypto.getRandomValues(new Uint8Array(1))[0]&15>>Number(c)/4).toString(16));
        // Submit independently of Inertia's background list reloads. Generation is still queued on the server.
        const response=await fetch(applicationUrl(`${base}/drafts`),{
            method:'POST',credentials:'same-origin',headers:{Accept:'application/json','Content-Type':'application/json','X-Requested-With':'XMLHttpRequest','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content??''},
            body:JSON.stringify({mode:'test',key:testKey.current,count:1}),
        });
        const result=await response.json().catch(()=>null);
        if(!response.ok){
            if(response.status===422){
                testKey.current=null;
                const messages=Object.values(result?.errors??{}).flat().filter((value):value is string=>typeof value==='string');
                throw new Error(messages.join(' · ')||'Test generation could not be started. Check the saved AI settings.');
            }
            if(response.status===419)throw new Error('Your session has expired. Refresh the page and sign in again if needed.');
            if(response.status===401||response.status===403)throw new Error('You are not authorized to generate test drafts. Check your session and permissions.');
            throw new Error(requestFailureMessage(response));
        }
        if(response.status!==202||typeof result?.draft_id!=='number'||typeof result?.message!=='string'||typeof result?.redirect_url!=='string'){
            throw new Error('Submission could not be confirmed. Refresh the list before retrying.');
        }
        testKey.current=null;
        setTestNotice(result.message);
        await new Promise<void>(resolve=>{
            router.get(applicationUrl(result.redirect_url),{}, {preserveScroll:true,preserveState:true,
                onHttpException:()=>{setPollError(true);return false;},
                onNetworkError:()=>{setPollError(true);return false;},
                onSuccess:()=>setPollError(false),onFinish:()=>resolve(),
            });
        });
    }catch(e){setError(e instanceof Error?e.message:'Submission could not be confirmed. Refresh the list before retrying.');}
    finally{actionLock.current=false;setBusy(false);setTestSubmitting(false);}
 };
 const generateManual=()=>{if(!manualKey||!content.focus.trim()||!content.situation.trim())return;const {title,focus,difficulty,situation,learner_prompt,summary}=content;perform('post',`${base}/drafts`,{mode:'manual',key:manualKey,content:{title,focus,difficulty,situation,learner_prompt,summary}},true);};
 const retryDraft=(row:Draft,close=false)=>{
    if(!row.can_retry||remaining(row.retry_at,now)>0)return;
    if(row.slot_key.startsWith('daily-test:')||row.slot_key.startsWith('daily-backup:'))perform('post',`${base}/drafts/${row.id}/retry`,{},close);
    else perform('post',`${legacy}/generate`,{date:row.slot_key.slice(15),archive_recovery:row.slot_key.slice(15)<today||Boolean(row.publication_at&&Date.parse(row.publication_at.replace(' ','T')+(/Z$|[+-]\d\d:\d\d$/.test(row.publication_at)?'':'Z'))+settings.expiry_hours*3600000<=now)},close);
 };
 const remove=(id:number,kind:'drafts'|'published')=>{
    if(actionLock.current||!can('daily.delete'))return;
    if(!window.confirm(kind==='published'?'Delete this published challenge? It will no longer be publicly accessible. Member responses and history will be retained.':'Delete this draft? It will be removed from the challenge list. AI usage and request history will be retained.'))return;
    perform('delete',`${base}/${kind}/${id}`);
 };
 const edit=(row:Draft)=>{if(busy)return;router.get(applicationUrl(`${reviewListPath()}&draft=${row.id}`),{},fail);};
 const editPublished=(row:Published)=>{setError('');setPublished(row);setExpiry(row.expires_at?new Date(new Date(row.expires_at.replace(' ','T')+(/Z$|[+-]\d\d:\d\d$/.test(row.expires_at)?'':'Z')).getTime()+21600000).toISOString().slice(0,16):'');setDialogOpen(true);};
 const contentField=(key:'title'|'summary'|'situation'|'learner_prompt'|'focus',title:string,area=false)=><TextField name={`edit-${key}`} title={title} area={area} value={content[key]} onChange={v=>setContent({...content,[key]:v})}/>;
 return <AdminLayout title={title} subtitle={description} active={base} selectedDailySection={section} selectedDailyTab={tab} breadcrumb={['PMwaypoint','Administration','Daily Challenge',title]} headingAction={section==='challenges'&&!reviewId?<div className="pm-dc-heading-actions"><Button primary disabled={busy} onClick={create}>Create manual</Button></div>:undefined}><div className={`pm-dc-main ${section==='setup'?'pm-dc-setup':''}`}>{notice&&!error&&<p className="pm-admin-notice pm-admin-notice-success" role="status">{notice}</p>}{error&&!dialogOpen&&!reviewId&&<p className="pm-admin-notice pm-admin-notice-error" role="alert">{error}</p>}
 {section==='setup'&&<><nav className="pm-dc-tabs" aria-label="Setup sections">{tabs.map(t=><Link key={t.key} href={applicationUrl(`${base}?section=setup&tab=${t.key}`)} preserveScroll aria-current={tab===t.key?'page':undefined} className={tab===t.key?'is-active':''}><AdminTabLabel icon={t.key}>{t.title}</AdminTabLabel></Link>)}</nav>{tab==='schedule'?<Schedule key="schedule" settings={settings} rules={rules} today={today} fail={fail}/>:tab==='content'?<Topics key="content" rules={rules} busy={busy} fail={fail} coverConnection={props.coverConnection} coverSize={props.coverSize}/>:tab==='ai'?<AiSetup key="ai" coverModel={props.coverModel} coverConnection={props.coverConnection} rules={rules} settings={settings} connection={props.connection} reviewConnection={props.reviewConnection} timeout={props.timeout} fail={fail}/>:<History runs={props.runs} reviews={props.reviews} audit={props.audit} publications={props.publications} view={props.historyView} runStatus={props.runStatus}/>}</>}
 {section==='challenges'&&reviewRow&&<DailyDraftReview key={`${reviewRow.id}:${reviewRow.draft_updated_at}`} row={reviewRow} rules={rules} settings={settings} now={now} busy={busy} error={error} perform={perform} retryDraft={retryDraft} onBack={backToList} onRefresh={()=>router.reload(fail)}/>}
 {section==='challenges'&&!reviewId&&<section className="pm-admin-panel pm-dc-table-panel"><div className="pm-dc-overview"><div><small>Next configured generation</small><strong className="pm-dc-clock">{props.nextGenerationAt?duration(remaining(props.nextGenerationAt,now)):'Automation off'}</strong><small>{props.nextGenerationAt?stamp(props.nextGenerationAt):'—'}</small></div><div><small>Keyword / topic cooldown</small><strong>{rules.cooldown} days</strong></div><div><small>Publication time (Dhaka)</small><strong>{settings.publish_time}</strong><small>{settings.auto_publish?'Automatic':'Approval required'}</small></div></div><nav className="pm-dc-tabs pm-dc-challenge-tabs" aria-label="Challenge lists"><Link href={applicationUrl(`${base}?section=challenges&list=drafts`)} className={challengeList==='drafts'?'is-active':''} aria-current={challengeList==='drafts'?'page':undefined}>Drafts</Link><Link href={applicationUrl(`${base}?section=challenges&list=published`)} className={challengeList==='published'?'is-active':''} aria-current={challengeList==='published'?'page':undefined}>Published</Link><Link href={applicationUrl(`${base}?section=challenges&list=failed`)} className={challengeList==='failed'?'is-active':''} aria-current={challengeList==='failed'?'page':undefined}>Failed</Link></nav><div className="pm-dc-filter-toolbar pm-dc-list-toolbar">{challengeList!=='failed'&&<AdminChoice id="status-filter" label="Status" value={props.status==='draft'?'all':props.status??'all'} options={challengeList==='published'?choices([['all','All published'],['published','Published'],['closed','Closed']]):choices([['all','All drafts'],['pending_approval','Pending approval'],['approved','Approved'],['scheduled','Scheduled'],['queued','Queued'],['backup','Backup pool'],['test','Test drafts']])} onChange={v=>router.get(applicationUrl(base),{section:'challenges',list:challengeList,status:v},{preserveScroll:true,...fail})}/>}<div className="pm-dc-list-actions">{challengeList==='drafts'&&<Button primary disabled={busy} onClick={generateTest}>{testSubmitting?'Submitting…':'Generate test drafts'}</Button>}<Button disabled={busy} onClick={()=>router.reload({...fail,onSuccess:()=>setPollError(false)})}>Refresh</Button></div></div>{testNotice&&challengeList==='drafts'&&<p className="pm-admin-notice pm-admin-notice-success" role="status">{testNotice}</p>}{pollError&&<p className="pm-dc-muted" role="status">Live status refresh is unavailable. Last confirmed at {stamp(props.serverNow)}. Use Refresh to try again.</p>}{props.drafts&&<ChallengeTable page={props.drafts} name={challengeList==='failed'?'Failed challenges':'Drafts'}>{props.drafts.data.map(row=><tr key={`d${row.id}`}><td data-label="Challenge"><strong>{!row.has_payload&&['queued','running'].includes(row.request_status??'')?'Generating challenge…':row.title}</strong><small>#{row.id} · {row.slot_key.startsWith('daily-test:')?'Test draft':row.created_by_ai?'AI generated':'Manual'}</small>{row.status==='failed'&&!row.error_code&&<small className="pm-admin-error">No specific failure reason was recorded.</small>}{row.error_code&&<small className={row.status==='failed'?'pm-admin-error':'pm-dc-muted'}>{row.status==='approved'?'Previous generation: ':''}{diagnostic(row.error_code,row.generation_diagnostics)}</small>}</td><td data-label="Topic / level">{!row.has_payload&&['queued','running'].includes(row.request_status??'')?<span className="pm-dc-generating" role="status">Generating…</span>:<><strong>{row.topic}</strong><small><Pill value={row.difficulty}/></small></>}{row.keywords.length>0&&<small>Keywords: {row.keywords.join(', ')}</small>}</td><td data-label="Status"><span role="status"><Pill value={draftStatus(row,now,settings)}/></span>{(rules.cover_enabled||row.cover_status)&&row.has_payload&&<small role="status">Cover: {row.cover_status==='running'?'Generating image':row.cover_status?label(row.cover_status):'Not generated'}{row.cover_error_code ? ` · ${diagnostic(row.cover_error_code)}` : ''}</small>}</td><td data-label="Activity"><DraftActivity row={row} now={now}/></td><td data-label="Actions"><ReportRowActions>
 {row.status==='approved'&&row.has_payload?<><ReportRowAction icon={can('daily.edit_all')?Pencil:Eye} label={can('daily.edit_all')?'Edit draft':'View draft'} disabled={busy||['queued','running','unknown'].includes(row.cover_status??'')} onClick={()=>edit(row)}/>{can('daily.publish')&&<ReportRowAction icon={Send} label="Release challenge" disabled={busy||['queued','running','unknown'].includes(row.cover_status??'')||(rules.cover_enabled&&!row.cover_ready)} onClick={()=>perform('post',`${base}/drafts/${row.id}/release`)}/>}</>:<ReportRowAction icon={row.has_payload&&['pending_review','scheduled'].includes(row.status)?ClipboardCheck:Eye} label={row.has_payload&&['pending_review','scheduled'].includes(row.status)?'Review draft':'View details'} disabled={busy} onClick={()=>edit(row)}/>}
 {can('daily.upload')&&can('daily.publish')&&rules.cover_enabled&&row.has_payload&&(row.status==='approved'||(row.slot_key.startsWith('daily-scenario:')&&['scheduled','pending_review'].includes(row.status)))&&!row.cover_ready&&(!row.cover_status||row.cover_status==='failed')&&<ReportRowAction icon={ImagePlus} label={row.cover_status==='failed'?'Retry image':'Generate cover'} disabled={busy} onClick={()=>perform('post',`${base}/drafts/${row.id}/cover`,{retry:row.cover_status==='failed'})}/>}
 {can('daily.edit_all')&&can('daily.publish')&&row.can_retry&&<ReportRowAction icon={RefreshCw} label="Retry generation" disabled={busy||remaining(row.retry_at,now)>0} onClick={()=>retryDraft(row)}/>}
 {can('daily.delete')&&<ReportRowAction icon={Trash2} danger label={['reserved','queued','running'].includes(row.request_status??'')||['queued','running'].includes(row.cover_status??'')?'Delete unavailable while generation is active':'Delete draft'} disabled={busy||['reserved','queued','running'].includes(row.request_status??'')||['queued','running'].includes(row.cover_status??'')||Boolean(row.attempt_history?.some(a=>!['completed','failed','cancelled','provider_status_unknown'].includes(a.status)))} onClick={()=>remove(row.id,'drafts')}/>}
 </ReportRowActions></td></tr>)}</ChallengeTable>}{props.published&&<ChallengeTable page={props.published} name="Published challenges">{props.published.data.map(row=><tr key={`p${row.id}`}><td data-label="Challenge"><strong>{row.title}</strong><small>{fmt(row.daily_slot)} · {row.ai_generated?'AI generated':'Manual'}</small></td><td data-label="Topic / level">{row.focus}<small><Pill value={row.difficulty}/></small></td><td data-label="Status"><Pill value={row.status}/><small role="status">Cover: {row.cover_ready?'Ready':row.cover_status==='running'?'Generating image':row.cover_status?label(row.cover_status):'Not generated'}{row.cover_error_code?` · ${diagnostic(row.cover_error_code)}`:''}</small></td><td data-label="Activity">{['queued','running'].includes(row.cover_status??'')?<GenerationProgress title="Generating cover image" queued={row.cover_status==='queued'} usage={row.usage}/>:<GenerationUsage usage={row.usage}/>}<small>Published: {row.published_at?stamp(row.published_at):'—'}</small><small>Expires: {row.expires_at?stamp(row.expires_at):'—'}</small></td><td data-label="Actions"><ReportRowActions>
 {can('daily.edit_all')&&<ReportRowAction icon={Pencil} label="Edit challenge expiry" disabled={busy} onClick={()=>editPublished(row)}/>}
 <ReportRowAction icon={Eye} label="View challenge" href={applicationUrl(`/scenarios/${row.slug}`)}/>
 {can('daily.upload')&&can('daily.publish')&&rules.cover_enabled&&!row.cover_ready&&row.cover_draft_id!==null&&(!row.cover_status||['failed','ready'].includes(row.cover_status))&&<ReportRowAction icon={ImagePlus} label={row.cover_status==='failed'?'Retry image':'Generate cover'} disabled={busy} onClick={()=>perform('post',`${base}/drafts/${row.cover_draft_id}/cover`,{scenario_id:row.id,retry:row.cover_status==='failed'})}/>}
 {can('daily.delete')&&<ReportRowAction icon={Trash2} danger label={['queued','running'].includes(row.cover_status??'')?'Delete unavailable while cover generation is active':'Delete published challenge'} disabled={busy||['queued','running'].includes(row.cover_status??'')} onClick={()=>remove(row.id,'published')}/>}
 </ReportRowActions></td></tr>)}</ChallengeTable>}</section>}
 <dialog ref={dialog} className="pm-career-settings-dialog pm-dc-editor" aria-labelledby="dc-editor-title" onCancel={e=>{if(busy)e.preventDefault();}} onClose={()=>{setManualOpen(false);setDialogOpen(false);setPublished(null);setError('');}}><div className="pm-career-settings-dialog-head"><h2 id="dc-editor-title">{manualOpen?'Create manual draft':published?'Edit published challenge':'Daily Challenge'}</h2><button type="button" className="pm-admin-button pm-dc-dialog-close" disabled={busy} onClick={()=>dialog.current?.close()}>Close</button></div><div className="pm-dc-dialog-body" ref={dialogBody}>{error&&<p className="pm-admin-notice pm-admin-notice-error" role="alert">{error}</p>}{manualOpen?<div className="pm-dc-form"><p className="pm-dc-muted">Enter the case details. AI will complete the draft and generate scenario-specific assessment criteria using your saved template.</p>{contentField('title','Title (optional)')}{contentField('focus','Topic')}<AdminChoice id="manual-level" portalContainer={dialog.current} label="Difficulty" value={content.difficulty} options={choices([['Beginner','Beginner'],['Intermediate','Intermediate'],['Advanced','Advanced']])} onChange={v=>setContent({...content,difficulty:v})}/>{contentField('situation','Scenario description',true)}{contentField('learner_prompt','Decision question (optional)',true)}{contentField('summary','Key takeaway (optional)',true)}</div>:published?<form className="pm-dc-form" onSubmit={e=>{e.preventDefault();if(expiry)perform('put',`${legacy}/${published.id}/expires`,{expires_at:`${expiry}:00+06:00`,reason:'Administrator adjusted challenge expiration'},true);}}><strong>{published.title}</strong><Link href={applicationUrl(`/scenarios/${published.slug}`)}>View challenge</Link><TextField name="expiry" title="Expires (Dhaka time)" type="datetime-local" value={expiry} onChange={setExpiry}/><Button primary type="submit" disabled={busy||!expiry}>Update expiry</Button></form>:null}</div>{manualOpen&&<div className="pm-dc-actions pm-dc-actions-end pm-dc-dialog-footer"><Button disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</Button><Button primary disabled={busy||!content.focus.trim()||!content.situation.trim()} onClick={generateManual}>{busy?'Saving…':'Save & generate'}</Button></div>}</dialog></div></AdminLayout>;
}
