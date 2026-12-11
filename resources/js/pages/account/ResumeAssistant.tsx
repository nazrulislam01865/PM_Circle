import { applicationUrl } from '@/lib/application-url';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { ArrowRight, FileText, Info, Sparkles, UploadCloud, UserRound, LoaderCircle, CircleAlert, CheckCircle2, ChevronDown } from 'lucide-react';
import { MemberDashboardLayout } from '@/layouts/pm/MemberDashboardLayout';
import { FormField } from '@/components/pm/FormField';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ResumeAiReview, type ResumeAiProps, type ResumeReviewReceipt } from '@/components/profile/ResumeAiReview';
import { resumeAnalysisContext } from '@/components/profile/resumeAnalysisContext';
import { resumeSuggestionContext } from '@/components/profile/resumeSuggestionContext';
import { ResumeDraftPreview, sampleResume, type ResumeExtra, type ResumeFields } from '@/components/profile/ResumeDraftPreview';
import { qualityChecks } from '@/components/profile/resumeQuality';
import { normalizeResumeContacts } from '@/components/profile/resumeContactValue';
import { exportResumeDraft, type ResumeExportFormat } from '@/components/profile/resumeExport';
import type { ResumeLongField, ResumeSectionId } from '@/components/profile/resumeFieldSchema';
import { ProfileSectionJump } from '@/components/profile/ProfileSectionJump';
import { ProfileWorkspaceHeader } from '@/components/profile/ProfileWorkspaceHeader';
import { contactFields, resumeIdentityFields, ResumeRepeatableSection, sampleDocument, type ResumeDocument, type ResumeContactKey } from '@/components/profile/ResumeDocumentFields';
import type { DashboardShellData } from '@/types/dashboard';
import '../../../css/pm-resume-assistant.css';

import { privateResumeSections as resumeSections } from '@/components/profile/resumeFieldSchema';
const jumpSections = [{id:'basic',label:'Basic details'},{id:'summary',label:'Personal Profile'},...resumeSections.map(section=>({id:section.id,label:section.title}))] as const;
type Section = typeof jumpSections[number]['id'];
type SuggestionTarget = { label: string; text: string } & ({kind:'summary'} | {kind:'entry'; section:ResumeSectionId; index:number; field:ResumeLongField});
type Draft = Partial<ResumeFields> & { version: string; document?: ResumeDocument };
type Extracted = { fields: Partial<ResumeFields>; document: Partial<ResumeDocument>; warnings: string[]; source_text: string; credits_charged?: number };
type Props = ResumeAiProps & { profile: { fields: ResumeFields; version: string; extra: ResumeExtra; document: ResumeDocument }; draft: Draft | null; aiExtractionEnabled?: boolean; aiExtractionCreditRate?: number | null };
const labels: Record<keyof ResumeFields, string> = { ...Object.fromEntries(resumeIdentityFields) as Record<typeof resumeIdentityFields[number][0],string>, company:'Company',summary:'Summary',period:'Employment period',responsibilities:'Responsibilities',skills:'Skills',degree:'Degree',institution:'Institution',certification:'Certification' };
const limits: Record<keyof ResumeFields, number> = { name:255,email:255,role:80,company:150,location:241,summary:2000,period:110,responsibilities:4000,skills:5000,degree:180,institution:180,certification:100 };

function EditorSection({ id, icon, children }: { id: Section; icon: ReactNode; children: ReactNode }) {
    return <section className="pm-resume-editor-section" id={`resume-${id}`} aria-labelledby={`resume-${id}-title`}><h3 id={`resume-${id}-title`}>{icon}{jumpSections.find(section=>section.id===id)?.label}</h3>{children}</section>;
}

export default function ResumeAssistant({ profile, draft, resumes, features, aiExtractionEnabled = false, aiExtractionCreditRate = null }: Props) {
    const { memberShell, profileResumeImportsVisible } = usePage<{ memberShell: DashboardShellData; profileResumeImportsVisible?: boolean }>().props;
    const [data,setData] = useState<ResumeFields>(()=>Object.fromEntries(Object.entries(profile.fields).map(([key,value])=>[key, String(draft && key in draft ? draft[key as keyof ResumeFields] ?? '' : value ?? '')])) as ResumeFields);
    const [cv,setCv] = useState<ResumeDocument>(()=>normalizeResumeContacts(draft?.document ?? profile.document, draft?.name ?? profile.fields.name));
    const [version,setVersion] = useState(draft?.version ?? profile.version);
    const [sample,setSample] = useState(false);
    const [previewOnly,setPreviewOnly] = useState(false);
    const editorScroll = useRef<number|null>(null);
    const checks = useMemo(() => qualityChecks(data, cv), [data, cv]);
    const qualityScore = checks.reduce((total, check) => total + check.points, 0);
    useLayoutEffect(()=>{
        if (previewOnly) document.getElementById('resume-full-preview')?.scrollIntoView({block:'start'});
        else if (editorScroll.current!==null) {window.scrollTo({top:editorScroll.current});editorScroll.current=null;}
    },[previewOnly]);
    const [exportError,setExportError] = useState('');
    const [exporting,setExporting] = useState<ResumeExportFormat|null>(null);
    const exportInFlight = useRef(false);
    const [errors,setErrors] = useState<Record<string,string>>({});
    const [message,setMessage] = useState('');
    const [busy,setBusy] = useState(false);
    const [aiSection,setAiSection] = useState<SuggestionTarget|'analysis'|null>(null);
    const [suggestionBusy,setSuggestionBusy] = useState(false);
    const [reviewBusy,setReviewBusy] = useState(false);
    const [reviewReceipt,setReviewReceipt] = useState<ResumeReviewReceipt|null>(null);
    const [reviewSource,setReviewSource] = useState('draft');
    const reviewRequestKey = useRef<string|null>(null);
    const canRewrite = features.some(feature=>feature.code==='resume_rewrite');
    const editorBusy = busy || suggestionBusy;
    const [uploadFile,setUploadFile] = useState<File|null>(null);
    const [dragging,setDragging] = useState(false);
    const [extracted,setExtracted] = useState<Extracted|null>(null);
    const [uploadError,setUploadError] = useState('');
    const [importStage,setImportStage] = useState<'reading'|'queued'|'running'>('reading');
    const [importMode,setImportMode] = useState<'ai'|'local'>('local');
    const [uploadReference,setUploadReference] = useState<number|null>(null);
    const [useAiExtraction,setUseAiExtraction] = useState(false);
    const [submitConfirm,setSubmitConfirm] = useState(false);
    const input = useRef<HTMLInputElement>(null);
    const inFlight = useRef(false);
    const realDraft = useRef<{fields:ResumeFields; document:ResumeDocument}|null>(null);
    const update = (key: keyof ResumeFields, value: string) => { if(key==='summary')setAiSection(old=>old && old!=='analysis' && old.kind==='summary'?null:old); setData(old=>({...old,[key]:value})); setErrors(old=>({...old,[key]:''})); setMessage(''); };
    const reset = () => { setAiSection(null); realDraft.current=null; setData(profile.fields); setCv(profile.document); setVersion(profile.version); setSample(false); setErrors({}); setMessage(''); };
    const save = (action: 'draft'|'submit') => {
        if (inFlight.current || sample || suggestionBusy) return;
        setSubmitConfirm(false);
        inFlight.current=true; setBusy(true); setErrors({}); setMessage('');
        router.post(applicationUrl('/dashboard/resume-assistant'), {...data,document:cv,version,action,sync_profile:action==='submit'}, { preserveScroll:true, preserveState: true, onError: messages=>setErrors(messages), onSuccess:page=>{if(action==='submit'){const updated=page.props.profile as Props['profile'];setData(updated.fields);setCv(updated.document);setVersion(updated.version);}setMessage(action==='draft'?'Draft saved for this session.':'Profile submitted.');}, onFinish:()=>{inFlight.current=false;setBusy(false);} });
    };
    const exportCurrent = async (format: ResumeExportFormat) => {
        if (sample || busy || exportInFlight.current) return;
        exportInFlight.current=true;setExporting(format);setExportError('');
        try { await exportResumeDraft(data,cv,format); }
        catch(error) {setExportError(error instanceof Error?error.message:'Unable to export the résumé.');}
        finally {exportInFlight.current=false;setExporting(null);}
    };
    const selectFile = (files: FileList | null) => {
        if (editorBusy || inFlight.current || !files?.length) return;
        const file=files[0];
        if (files.length!==1 || !/\.(pdf|docx)$/i.test(file.name) || file.size>5*1024*1024 || file.size===0) {setErrors(old=>({...old,upload:'Choose one non-empty PDF or DOCX file up to 5 MB.'}));return;}
        setErrors(old=>({...old,upload:''}));setExtracted(null);setUploadError('');setUploadReference(null);setUseAiExtraction(false);setUploadFile(file);
    };
    const choose = (event: ChangeEvent<HTMLInputElement>) => {
        selectFile(event.currentTarget.files);event.currentTarget.value='';
    };
    const upload = async (withAi = useAiExtraction) => {
        if (!uploadFile || inFlight.current) return;
        inFlight.current=true;setBusy(true);setUploadError('');setUploadReference(null);setImportStage('reading');setImportMode(withAi?'ai':'local');
        const payload=new FormData();payload.append('resume',uploadFile);if(withAi){payload.append('use_ai','1');payload.append('ai_consent','1');}
        try {
            let response=await fetch(applicationUrl('/dashboard/resume-assistant/extract'), {method:'POST',headers:{Accept:'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content??''},body:payload,cache:'no-store',signal:AbortSignal.timeout(withAi?145000:45000)});
            if (response.status===419 || response.status===401) throw new Error('Your session has expired. Sign in again to continue.');
            if (response.status===413) throw new Error('This file is too large. Choose a smaller file.');
            if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Import is temporarily unavailable. Try again later.');
            let result=await response.json();
            // AI imports run in the existing interactive worker. Never resend a paid request while polling.
            const importId = result.import_id;
            const deadline = Date.now()+390000;
            while (response.status===202) {
                if (typeof importId!=='string' || !/^[0-9a-f-]{36}$/i.test(importId)) throw new Error('The import reference was missing. Please try again.');
                setImportStage(result.status==='running'?'running':'queued');
                if (Date.now()>=deadline) throw new Error('The AI import is taking longer than expected. Try again after it finishes or import without AI.');
                await new Promise(resolve=>setTimeout(resolve,3000));
                response=await fetch(applicationUrl(`/dashboard/resume-assistant/extract/${encodeURIComponent(importId)}`), {headers:{Accept:'application/json'},credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(15000)});
                if (response.status===401 || response.status===419) throw new Error('Your session has expired. Sign in again to continue.');
                if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Unable to check the import. Please try again later.');
                result=await response.json();
            }
            if (!response.ok) {
                if (Number.isSafeInteger(result.reference) && result.reference>0) setUploadReference(result.reference);
                if (result.code && typeof result.message==='string') throw new Error(result.message);
                if (response.status===429) {const retry=Number(response.headers.get('Retry-After'));throw new Error(retry>0?`Please wait ${retry} seconds before trying again.`:'Too many requests. Try again shortly.');}
                if (response.status===404) throw new Error('This import has expired. Choose your document again.');
                if (response.status===403) throw new Error('This import is not available to your account.');
                throw new Error(response.status===422?(result.errors?.resume?.[0]??'Choose a valid PDF or DOCX.'):'Import is temporarily unavailable. Try again later.');
            }
            if (!result.fields || !result.document || !Array.isArray(result.warnings) || typeof result.source_text!=='string') throw new Error('The extraction response was incomplete. Please try again.');
            setExtracted({...result, document:normalizeResumeContacts(result.document,result.fields.name)});
        } catch (error) {setUploadError(error instanceof Error&&error.name==='TimeoutError'?'Import is taking longer than expected. Try again later or import without AI.':error instanceof Error?error.message:'Unable to extract this document.');}
        finally {inFlight.current=false;setBusy(false);}
    };
    const applyExtracted = () => {
        if (!extracted || editorBusy) return;
        setAiSection(null);
        const fields={...extracted.fields};delete fields.email;
        const base=sample?(realDraft.current?.fields??profile.fields):data;
        const baseCv=sample?(realDraft.current?.document??profile.document):cv;
        setData({...base,...fields});setCv(normalizeResumeContacts({...baseCv,...extracted.document},fields.name??base.name));
        setSample(false);realDraft.current=null;setUploadFile(null);setExtracted(null);setUploadError('');setErrors({});
        setMessage('Extracted details added to your draft. Review all fields before saving or submitting.');
        document.getElementById('resume-basic')?.scrollIntoView({block:'start'});
    };
    const field = (key:keyof ResumeFields, multiline=false, hint?:string) => <FormField key={key} label={labels[key]} htmlFor={`resume-field-${key}`} error={errors[key]} hint={hint}>
        {multiline ? <textarea className="pm-textarea" id={`resume-field-${key}`} rows={3} maxLength={limits[key]} disabled={editorBusy} value={data[key]} aria-invalid={!!errors[key]} aria-describedby={errors[key]?`resume-field-${key}-error`:hint?`resume-field-${key}-hint`:undefined} onChange={event=>update(key,event.target.value)}/> : <input className="pm-input" id={`resume-field-${key}`} type={key==='email'?'email':'text'} maxLength={limits[key]} disabled={editorBusy} readOnly={key==='email'&&!sample} value={data[key]} aria-invalid={!!errors[key]} aria-describedby={errors[key]?`resume-field-${key}-error`:hint?`resume-field-${key}-hint`:undefined} onChange={event=>update(key,event.target.value)}/>}
    </FormField>;
    const suggestSummary = () => canRewrite && <button type="button" className="pm-resume-suggest" onClick={()=>setAiSection({kind:'summary',label:'Professional summary',text:data.summary})} disabled={editorBusy||sample||data.summary.trim().length<2} title={data.summary.trim().length<2?'Enter your own details before requesting a suggestion.':undefined}><Sparkles aria-hidden="true"/> Suggest with AI</button>;
    const applySuggestion = (target: SuggestionTarget, text: string) => {
        if (target.kind === 'summary') { if(data.summary!==target.text)return; update('summary',text.slice(0,limits.summary)); }
        else {
            if(cv[target.section][target.index]?.[target.field]!==target.text)return;
            setCv(old=>({...old,[target.section]:old[target.section].map((row,i)=>i===target.index ? {...row,[target.field]:text.slice(0,4000)} : row)}));
            setErrors(old=>({...old,[`document.${target.section}.${target.index}.${target.field}`]:''}));
            setMessage('');
        }
        setAiSection(null);
    };
    const inlineSuggestion = (target: SuggestionTarget) => <ResumeAiReview key={target.kind==='summary'?'summary':`${target.section}-${target.index}-${target.field}`} resumes={[]} features={features} draftOnly currentDraft={target.text} cvContext={resumeSuggestionContext(target,data.role,cv,data.summary,Math.max(0,Math.min(features.find(feature=>feature.code==='resume_rewrite')?.max_input_chars??5000,5000)-Array.from(target.text.trim()).length))} initialSection={target.label} maxSuggestionLength={target.kind==='summary'?limits.summary:4000} onBusyChange={setSuggestionBusy} onKeepOriginal={()=>setAiSection(null)} onSuggestion={text=>applySuggestion(target,text)}/>;
    const stale=version!==profile.version;
    const updateContact=(key:ResumeContactKey,value:string)=>{setCv(old=>({...old,[key]:value}));setMessage('');setErrors(old=>({...old,[`document.${key}`]:''}));};
    return <MemberDashboardLayout dashboard={memberShell}><Head title="AI Resume Assistant — PMwaypoint"/>
        <div className="pm-profile-page">
            <ProfileWorkspaceHeader tab="assistant" memberId={memberShell.member.id} canUseAssistant onTab={tab=>router.visit(applicationUrl(`/settings/profile?tab=${tab}`),{preserveScroll:false,replace:true})}/>
            <div className="pm-resume-builder">
            {!previewOnly && <ProfileSectionJump sections={jumpSections} targetPrefix="resume-" label="Résumé sections" completion={qualityScore} completionMax={checks.length} completionLabel="Résumé quality"/>}
            {sample && <div className="pm-resume-builder-notice" role="status"><Info aria-hidden="true"/>Demo workspace · Fictional sample data. Changes stay in this browser.</div>}
            {stale && !sample && <div className="pm-resume-builder-notice" role="alert">Your saved draft predates a profile update. <button type="button" className="pm-button pm-button-outline" disabled={editorBusy} onClick={reset}>Reload profile details</button></div>}
            {previewOnly ? <div className="pm-resume-preview-only" id="resume-full-preview"><div className="pm-resume-preview-toolbar"><button type="button" className="pm-button pm-button-outline" onClick={()=>setPreviewOnly(false)}>Back to editor</button>{!sample&&<div className="pm-resume-builder-actions"><button type="button" className="pm-button pm-button-outline" disabled={busy||!!exporting} onClick={()=>exportCurrent('pdf')}>{exporting==='pdf'?'Preparing…':'Print / Save as PDF'}</button><button type="button" className="pm-button pm-button-outline" disabled={busy||!!exporting} onClick={()=>exportCurrent('word')}>{exporting==='word'?'Preparing…':'Download Word résumé'}</button></div>}</div>{exportError&&<p className="pm-error" role="alert">{exportError}</p>}<ResumeDraftPreview data={data} document={cv}/>{profileResumeImportsVisible && <Link href={applicationUrl("/settings/profile?tab=imports")} className="pm-button pm-button-outline">Manage uploaded résumé</Link>}</div> : <>
                <div className="pm-resume-builder-grid">
                <div className="pm-resume-builder-card pm-resume-editor">
                    <section className="pm-resume-editor-section pm-resume-import-head" aria-labelledby="resume-import-title">
                        <h3 id="resume-import-title">Import your résumé</h3>
                        <div className="pm-resume-upload-field">
                            <input ref={input} type="file" accept=".pdf,.docx" hidden disabled={editorBusy} onChange={choose}/>
                            <button type="button" className={`pm-resume-dropzone${dragging ? ' is-dragging' : ''}`} aria-describedby="resume-import-formats" disabled={editorBusy} onClick={()=>input.current?.click()}
                                onDragOver={event=>{event.preventDefault();if(!editorBusy)setDragging(true);}} onDragLeave={()=>setDragging(false)} onDrop={event=>{event.preventDefault();setDragging(false);selectFile(event.dataTransfer.files);}}>
                                <UploadCloud size={30} aria-hidden="true"/>
                                <span>Drag and drop your résumé here</span>
                                <span className="pm-resume-choose">Choose file</span>
                            </button>
                            <small className="pm-resume-upload-hint" id="resume-import-formats">PDF or DOCX · Up to 5 MB</small>
                        </div>
                        <div className="pm-resume-builder-actions pm-resume-import-actions">
                            <button type="button" className="pm-button pm-button-outline" disabled={editorBusy} onClick={()=>{setAiSection(null);if(!sample)realDraft.current={fields:data,document:cv};setSample(true);setData({...sampleResume});setCv(sampleDocument());setErrors({});setMessage('');}}>Use sample CV</button>
                            <button type="button" className="pm-resume-suggest" disabled={editorBusy} onClick={()=>{if(sample){setAiSection(null);setData(realDraft.current?.fields??profile.fields);setCv(realDraft.current?.document??profile.document);realDraft.current=null;setSample(false);setErrors({});setMessage('');}document.getElementById('resume-field-name')?.focus();}}>{sample?'Return to my résumé':'Enter manually'} <ArrowRight aria-hidden="true"/></button>
                        </div>
                        {errors.upload && <p className="pm-error" role="alert">{errors.upload}</p>}
                        {message.startsWith('Extracted details')&&<p role="status" className="pm-resume-builder-meta">{message}</p>}
                    </section>
                    <EditorSection id="basic" icon={<UserRound aria-hidden="true"/>}><div className="pm-resume-field-grid">{resumeIdentityFields.map(([key])=>field(key,false,key==='email'?'Change your account email in Edit profile.':key==='location'?'City, Country':undefined))}{contactFields.map(([key,label])=><FormField key={key} label={label} htmlFor={`resume-contact-${key}`} error={errors[`document.${key}`]}><input id={`resume-contact-${key}`} className="pm-input" maxLength={255} disabled={editorBusy} value={cv[key]??''} onChange={e=>updateContact(key,e.target.value)}/></FormField>)}</div></EditorSection>
                    <EditorSection id="summary" icon={<FileText aria-hidden="true"/>}>{field('summary',true)}{suggestSummary()}{!sample&&aiSection&&aiSection!=='analysis'&&aiSection.kind==='summary'&&inlineSuggestion(aiSection)}</EditorSection>
                    {resumeSections.map(section=><EditorSection key={section.id} id={section.id} icon={<FileText aria-hidden="true"/>}><ResumeRepeatableSection section={section} rows={cv[section.id]??[]} errors={errors} disabled={editorBusy} suggestionsDisabled={sample} onSuggest={canRewrite?(index,field,label,text)=>setAiSection({kind:'entry',section:section.id as ResumeSectionId,index,field,label,text}):undefined} renderSuggestion={(index,field)=>!sample&&aiSection&&aiSection!=='analysis'&&aiSection.kind==='entry'&&aiSection.section===section.id&&aiSection.index===index&&aiSection.field===field?inlineSuggestion(aiSection):null} onChange={rows=>{setAiSection(old=>old&&old!=='analysis'&&old.kind==='entry'&&old.section===section.id?null:old);setCv(old=>({...old,[section.id]:rows}));setErrors(old=>Object.fromEntries(Object.entries(old).filter(([key])=>!key.startsWith(`document.${section.id}.`))));setMessage('');}}/></EditorSection>)}
                    <section className="pm-resume-editor-footer pm-profile-editor-actions" aria-label="Résumé draft actions"><div><p className="pm-resume-builder-meta">{sample?'Sample data cannot be submitted.':'Review your draft before submitting.'}</p>{message&&<p role="status" className="pm-resume-builder-meta">{message}</p>}{Object.entries(errors).filter(([key,value])=>value&&key!=='upload').length>0&&<p role="alert" className="pm-error">{Object.values(errors).find(Boolean)}</p>}</div><div className="pm-resume-builder-actions"><button type="button" className="pm-button pm-button-outline" disabled={editorBusy} onClick={()=>router.visit(applicationUrl('/settings/profile?tab=overview'))}>Cancel</button><button type="button" className="pm-button pm-button-outline" disabled={editorBusy||sample} onClick={()=>save('draft')}>Save draft</button><button type="button" className="pm-button" disabled={editorBusy||sample||stale} onClick={()=>setSubmitConfirm(true)}>{busy?'Saving…':'Submit profile'}</button></div></section>
                </div>
                <aside className="pm-resume-builder-aside" aria-label="Résumé preview and actions">
                    {features.some(feature=>feature.code==='resume_analyze')&&<button type="button" className="pm-button pm-button-outline" disabled={editorBusy||sample} onClick={()=>setAiSection('analysis')}><Sparkles aria-hidden="true"/> Review résumé with AI</button>}<button type="button" className="pm-button pm-button-outline" disabled={editorBusy} onClick={()=>{setAiSection(null);editorScroll.current=window.scrollY;setExportError('');setPreviewOnly(true);}}>View full résumé</button><ResumeDraftPreview data={data} document={cv}/>
                </aside>
            </div></>}
            </div>
        </div>
        <Dialog open={submitConfirm} onOpenChange={setSubmitConfirm}><DialogContent className="pm-resume-builder-dialog"><DialogHeader><DialogTitle>Submit profile</DialogTitle><DialogDescription>Apply the reviewed résumé to your profile Overview and Edit profile, and save the complete CV privately. Matching entries are updated and new entries added; existing records and verified credentials are preserved. Your existing profile visibility settings apply to the imported fields.</DialogDescription></DialogHeader><div className="pm-resume-builder-actions"><button type="button" className="pm-button pm-button-outline" onClick={()=>setSubmitConfirm(false)}>Cancel</button><button type="button" className="pm-button" disabled={busy||sample||stale} onClick={()=>save('submit')}>Submit profile</button></div></DialogContent></Dialog>
        <Dialog open={!!uploadFile} onOpenChange={open=>{if(!open&&!busy){setUploadFile(null);setExtracted(null);}}}>
            <DialogContent className={`pm-resume-builder-dialog pm-resume-upload-dialog${extracted?' is-review':''}`} showCloseButton={!busy} onEscapeKeyDown={event=>{if(busy)event.preventDefault();}} onInteractOutside={event=>{if(busy)event.preventDefault();}}>
                <DialogHeader><DialogTitle>{extracted?'Review extracted résumé':'Import your résumé'}</DialogTitle><DialogDescription>{extracted?'Review the information before adding it to your draft.':'Choose how to import your document.'}</DialogDescription></DialogHeader>
                <div className="pm-resume-import-body" key={extracted?'review':'choose'}>
                    <div className="pm-resume-upload-file"><FileText aria-hidden="true"/><div><strong>{uploadFile?.name}</strong><p className="pm-resume-builder-meta">{Math.max(1,Math.ceil((uploadFile?.size??0)/1024))} KB · {uploadFile?.name.split('.').pop()?.toUpperCase()}</p></div></div>
                    {busy&&<div className="pm-resume-upload-status" role="status"><LoaderCircle className="animate-spin" aria-hidden="true"/><div><strong>{importStage==='queued'?'Waiting for AI':importStage==='running'?'Extracting résumé with AI…':'Reading your document…'}</strong><p className="pm-resume-builder-meta">{importMode==='ai'?'Your details will appear here when ready.':'This does not use AI credits.'}</p></div></div>}
                    {uploadError&&<div role="alert" className="pm-resume-upload-error"><CircleAlert aria-hidden="true"/><div><strong>Import could not finish</strong><p>{uploadError}</p>{uploadReference!==null&&<small>Support reference: #{uploadReference}</small>}</div></div>}
                    {extracted?<div className="pm-resume-extract-review">
                        <div className="pm-resume-import-success"><CheckCircle2 aria-hidden="true"/><div><strong>Résumé ready to review</strong><p>{Object.keys(extracted.fields).length} basic fields · {resumeSections.reduce((total,section)=>total+(extracted.document[section.id]?.length??0),0)} section entries</p></div></div>
                        <p className="pm-resume-builder-meta">Imported details replace existing entries in matching sections only. Other sections stay unchanged. Your saved profile is not changed until you submit it.</p>
                        <div className="pm-resume-review-group"><h4>Basic details</h4><dl className="pm-resume-extract-summary">{Object.entries(extracted.fields).filter(([key])=>key!=='summary').map(([key,value])=><div key={key}><dt>{labels[key as keyof ResumeFields]??key}</dt><dd>{value}</dd></div>)}{contactFields.filter(([key])=>!!extracted.document[key]).map(([key,label])=><div key={key}><dt>{label}</dt><dd>{extracted.document[key]}</dd></div>)}</dl>{extracted.fields.summary&&<details className="pm-resume-review-item"><summary>Professional summary<ChevronDown aria-hidden="true"/></summary><p>{extracted.fields.summary}</p></details>}</div>
                        <div className="pm-resume-review-group"><h4>Extracted sections</h4>{resumeSections.filter(section=>extracted.document[section.id]?.length).map(section=>{const rows=extracted.document[section.id]??[];return <details className="pm-resume-review-item" key={section.id}><summary><span>{section.title}</span><span className="pm-resume-review-count">{rows.length} {rows.length===1?'entry':'entries'}</span><ChevronDown aria-hidden="true"/></summary><div className="pm-resume-review-entries">{rows.map((row,index)=><dl key={index} className="pm-resume-review-entry">{Object.entries(row).filter(([,value])=>typeof value==='string'&&value.trim()).map(([field,value])=><div key={field}><dt>{field.charAt(0).toUpperCase()+field.slice(1)}</dt><dd>{value}</dd></div>)}</dl>)}</div></details>;})}</div>
                        {typeof extracted.credits_charged === 'number' && <p className="pm-resume-builder-meta">AI credits used: {extracted.credits_charged}</p>}
                        {extracted.warnings.map((warning,i)=><p className="pm-resume-builder-meta" key={i}>{warning}</p>)}
                        <details className="pm-resume-review-item"><summary>View extracted source text<ChevronDown aria-hidden="true"/></summary><pre>{extracted.source_text}</pre></details>
                    </div>:!busy&&<div className="pm-resume-import-options">
                        <div className="pm-resume-import-methods" role="group" aria-label="Import method">
                            <button type="button" className="pm-resume-method" aria-pressed={!useAiExtraction} onClick={()=>{setUseAiExtraction(false);setUploadError('');setUploadReference(null);}}><FileText aria-hidden="true"/><span><strong>Standard import</strong><small>Extract text without AI. No credits used.</small></span>{!useAiExtraction&&<CheckCircle2 aria-hidden="true"/>}</button>
                            {aiExtractionEnabled&&<button type="button" className="pm-resume-method" aria-pressed={useAiExtraction} onClick={()=>{setUseAiExtraction(true);setUploadError('');setUploadReference(null);}}><Sparkles aria-hidden="true"/><span><strong>AI import</strong><small>Organise details into résumé sections using shared AI credits.</small></span>{useAiExtraction&&<CheckCircle2 aria-hidden="true"/>}</button>}
                        </div>
                        {useAiExtraction&&<p className="pm-resume-builder-meta">By selecting Import with AI, you consent to sending extracted résumé text to the configured AI provider. {aiExtractionCreditRate===null?'Uses shared AI credits.':`${aiExtractionCreditRate} ${aiExtractionCreditRate===1?'credit':'credits'} per 1,000 tokens.`} Charged for successful imports.</p>}
                        <p className="pm-resume-builder-meta">Review the imported details before saving. Your saved profile stays unchanged.</p>
                    </div>}
                </div>
                <div className="pm-resume-builder-actions pm-resume-dialog-footer"><button type="button" className="pm-button pm-button-outline" disabled={busy} onClick={()=>{setUploadFile(null);setExtracted(null);}}>Cancel</button>{!extracted&&useAiExtraction&&uploadError&&<button type="button" className="pm-button pm-button-outline" disabled={busy} onClick={()=>{setUseAiExtraction(false);void upload(false);}}>Import without AI</button>}<button type="button" className="pm-button" disabled={busy} onClick={()=>extracted?applyExtracted():void upload()}>{busy?'Importing…':extracted?'Use extracted details':useAiExtraction?'Import with AI':'Import without AI'}</button></div>
            </DialogContent>
        </Dialog>
        <Dialog open={aiSection==='analysis'} onOpenChange={open=>{if(!open&&!reviewBusy)setAiSection(null);}}>
            <DialogContent className="pm-resume-builder-dialog pm-resume-analysis-dialog" overlayClassName="pm-resume-analysis-overlay" showCloseButton={!reviewBusy} onEscapeKeyDown={event=>{if(reviewBusy)event.preventDefault();}} onInteractOutside={event=>{if(reviewBusy)event.preventDefault();}}>
                <DialogHeader><DialogTitle>Review résumé with AI</DialogTitle><DialogDescription>Get personalized feedback on your résumé without changing your draft.</DialogDescription></DialogHeader>
                {aiSection==='analysis' && !sample && <ResumeAiReview key="analysis" resumes={resumes} features={features} onBusyChange={setReviewBusy} initialReceipt={reviewReceipt} onReceiptChange={setReviewReceipt} reviewRequestKey={reviewRequestKey} initialSource={reviewSource} onSourceChange={setReviewSource} onClose={()=>setAiSection(null)} currentDraft={resumeAnalysisContext(data,cv,features.find(feature=>feature.code==='resume_analyze')?.max_input_chars??18000)}/>}
            </DialogContent>
        </Dialog>
    </MemberDashboardLayout>;
}
