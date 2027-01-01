import { applicationUrl } from '@/lib/application-url';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type MouseEvent, type ReactNode } from 'react';
import { FileText, Info, LoaderCircle, UserRound, } from 'lucide-react';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import { FormField } from '@/components/pm/FormField';
import { focusNextField, useSaveShortcut } from '@/components/profile/resumeKeyboard';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ResumeAiReview, type ResumeAiProps, type ResumeReviewReceipt } from '@/components/profile/ResumeAiReview';
import { resumeAnalysisContext } from '@/components/profile/resumeAnalysisContext';
import { resumeSuggestionContext } from '@/components/profile/resumeSuggestionContext';
import { ResumeDraftPreview, sampleResume, type ResumeExtra, type ResumeFields } from '@/components/profile/ResumeDraftPreview';
import { normalizeResumeContacts } from '@/components/profile/resumeContactValue';
import { exportResumeDraft, type ResumeExportFormat } from '@/components/profile/resumeExport';
import { resumePlainText } from '@/components/profile/resumePlainText';
import type { ResumeLongField, ResumeSectionId } from '@/components/profile/resumeFieldSchema';
import { ResumeHistoryDialog, type ResumeHistoryContent } from '@/components/profile/ResumeHistoryDialog';
import { ResumeTemplatePicker } from '@/components/profile/ResumeTemplatePicker';
import { visibleResumeDocument, type ResumeBuilderTemplate } from '@/components/profile/resumeBuilderTemplates';
import { ResumeRewriteActions } from '@/components/profile/ResumeRewriteActions';
import { resumeBuilderGroups, groupForSection, type BuilderGroupId, type BuilderSection, resumeCompleteGroups } from '@/components/profile/resumeBuilderGroups';
import { contactFields, resumeIdentityFields, ResumeRepeatableSection, sampleDocument, type ResumeDocument, type ResumeContactKey } from '@/components/profile/ResumeDocumentFields';
import '../../../css/pm-resume-assistant.css';
import '../../../css/pm-career-prototype.css';
import '../../../css/pm-resume-redesign.css';
import { ResumeStartPanel } from '@/components/profile/ResumeStartPanel';
import { ResumeImportReview, importRows, importSource, type ImportRow } from '@/components/profile/ResumeImportReview';
import { ResumeToolbar } from '@/components/profile/ResumeToolbar';
import { ResumeStudioBar } from '@/components/profile/ResumeStudioBar';
import { ResumeSectionNav } from '@/components/profile/ResumeSectionNav';
import { applyResumeImportChoices, resumeImportChoices } from '@/components/profile/resumeImportChoices';

import type { ResumeLayout } from '@/components/profile/resumeLayout';
import { useResumeLayout } from '@/components/profile/useResumeLayout';
import { privateResumeSections as resumeSections } from '@/components/profile/resumeFieldSchema';
const jumpSections = [{id:'basic',label:'Basic details'},{id:'summary',label:'Personal Profile'},...resumeSections.map(section=>({id:section.id,label:section.title}))] as const;
type Section = typeof jumpSections[number]['id'];
type SuggestionTarget = { label: string; text: string; tailor?:boolean } & ({kind:'summary'} | {kind:'entry'; section:ResumeSectionId; index:number; field:ResumeLongField});
type Draft = Partial<ResumeFields> & { version: string; document?: ResumeDocument; completed_groups?: BuilderGroupId[]; template_id?:string };
type Extracted = { fields: Partial<ResumeFields>; document: Partial<ResumeDocument>; warnings: string[]; source_text: string; credits_charged?: number };
type Props = ResumeAiProps & { profile: { fields: ResumeFields; version: string; extra: ResumeExtra; document: ResumeDocument }; draft: Draft | null; layout?: ResumeLayout; templates: ResumeBuilderTemplate[]; aiExtractionEnabled?: boolean; aiExtractionCreditRate?: number | null; aiUsage?: { remaining: number; allocated: number; resets: string } | null };
const labels: Record<keyof ResumeFields, string> = { ...Object.fromEntries(resumeIdentityFields) as Record<typeof resumeIdentityFields[number][0],string>, company:'Company',summary:'Summary',period:'Employment period',responsibilities:'Responsibilities',skills:'Skills',degree:'Degree',institution:'Institution',certification:'Certification' };
const limits: Record<keyof ResumeFields, number> = { name:255,email:255,role:80,company:150,location:241,summary:2000,period:110,responsibilities:4000,skills:5000,degree:180,institution:180,certification:100 };

function EditorSection({ id, icon, children }: { id: Section; icon: ReactNode; children: ReactNode }) {
    return <section className="pm-resume-editor-section" id={`resume-${id}`} aria-labelledby={`resume-${id}-title`}><h3 id={`resume-${id}-title`}>{icon}{jumpSections.find(section=>section.id===id)?.label}</h3>{children}</section>;
}

export default function ResumeAssistant({ profile, draft, layout, templates, resumes, features, aiExtractionEnabled = false, aiExtractionCreditRate = null, aiUsage = null }: Props) {
    const { profileResumeImportsVisible, memberShell } = usePage<{ profileResumeImportsVisible?: boolean; memberShell?: { plan?: string; planName?: string } | null }>().props;
    const [data,setData] = useState<ResumeFields>(()=>Object.fromEntries(Object.entries(profile.fields).map(([key,value])=>[key, String(draft && key in draft ? draft[key as keyof ResumeFields] ?? '' : value ?? '')])) as ResumeFields);
    const [cv,setCv] = useState<ResumeDocument>(()=>normalizeResumeContacts(draft?.document ?? profile.document, draft?.name ?? profile.fields.name));
    const [version,setVersion] = useState(draft?.version ?? profile.version);
    const [templateId,setTemplateId]=useState(draft?.template_id??templates[0].id);
    const template=templates.find(t=>t.id===templateId)??templates[0];
    const layoutControl=useResumeLayout(layout);
    const [pickerOpen,setPickerOpen]=useState(false);
    const [historyOpen,setHistoryOpen]=useState(false);
    const [deleteOpen,setDeleteOpen]=useState(false);
    // Start and Import only report the outcome of deleting; other messages belong to the editor.
    const [deleteFinished,setDeleteFinished]=useState(false);
    const [sample,setSample] = useState(false);
    const [careerView, setCareerView] = useState<'start'|'import'|'editor'>('start');
    const [activeGroup,setActiveGroup] = useState<BuilderGroupId>('personal');
    const [activeSection,setActiveSection] = useState<BuilderSection>('basic');
    const [completed,setCompleted] = useState<BuilderGroupId[]>(()=>resumeBuilderGroups.filter(g=>draft?.completed_groups?.includes(g.id)).map(g=>g.id));
    const [started,setStarted] = useState<BuilderGroupId[]>(()=>[...new Set<BuilderGroupId>(['personal',...(draft?.completed_groups ?? [])])]);
        const [suggestionPreview,setSuggestionPreview] = useState<string|null>(null);
    const formScroll=useRef<HTMLDivElement>(null);
    const [workspace,setWorkspace]=useState<HTMLDivElement|null>(null);
    const activeIndex=resumeBuilderGroups.findIndex(g=>g.id===activeGroup);
    const invalidate=(id:BuilderGroupId)=>{setCompleted(old=>old.filter(g=>g!==id));setStarted(old=>old.includes(id)?old:[...old,id]);};
    const selectGroup=(id:BuilderGroupId)=>{
        setActiveGroup(id);const sections=resumeBuilderGroups.find(g=>g.id===id)!.sections;setActiveSection(sections.find(s=>s==='basic'||s==='summary'||template.sections.includes(s))??sections[0]);
        setStarted(old=>old.includes(id)?old:[...old,id]);setAiSection(null);setSuggestionPreview(null);
        formScroll.current?.scrollTo({top:0});
    };
    useLayoutEffect(()=>{
        const node=workspace;if(!node)return;
        // The header is taller on phones and tablets, so sticky tabs and previews need its real height.
        let header:HTMLElement|null=null;
        const measure=()=>{
            const current=document.querySelector<HTMLElement>('header.pm-member-compact-header');
            if(current&&current!==header){header=current;observer?.observe(current);}
            node.style.setProperty('--resume-workspace-top',`${Math.max(0,node.getBoundingClientRect().top+window.scrollY)}px`);
            if(header)node.style.setProperty('--growth-nav-height',`${header.offsetHeight}px`);
        };
        const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(()=>measure()):null;
        measure();
        if(node.parentElement)observer?.observe(node.parentElement);
        window.addEventListener('resize',measure);return()=>{observer?.disconnect();window.removeEventListener('resize',measure);};
    },[workspace]);
    const [previewOnly,setPreviewOnly] = useState(false);
    const editorScroll = useRef<number|null>(null);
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
    const [reviewField,setReviewField] = useState<SuggestionTarget|null>(null);
    const [reviewBusy,setReviewBusy] = useState(false);
    const [reviewReceipt,setReviewReceipt] = useState<ResumeReviewReceipt|null>(null);
    const score = reviewReceipt?.result?.score;
    const reviewScore = !sample && reviewReceipt?.status === 'completed' && typeof score === 'number' ? score : null;
    const [reviewSource,setReviewSource] = useState('draft');
    const reviewRequestKey = useRef<string|null>(null);
    const canRewrite = features.some(feature=>feature.code==='resume_rewrite');
    const editorBusy = busy || suggestionBusy || reviewBusy;
    const [pastedResume,setPastedResume]=useState('');
    // The URL only carries the stage, never private form content. Back/forward changes the
    // view in-place so unsaved material is not discarded during workspace navigation.
    type CareerStage = 'start' | 'import' | 'editor' | 'review' | 'preview';
    const canAnalyze=features.some(feature=>feature.code==='resume_analyze');
    const reviewAllowed=(canAnalyze || canRewrite) && !sample;
    const navLock=useRef(false);
    const stageRef=useRef<CareerStage>('start');
    const showStage=(stage:CareerStage)=>{
        const target=stage==='review' && !reviewAllowed ? 'editor' : stage;
        stageRef.current=target;setDeleteFinished(false);setCareerView(target==='start'||target==='import'?target:'editor');
        setPreviewOnly(target==='preview');setAiSection(target==='review'?'analysis':null);setReviewField(null);setSuggestionPreview(null);
    };
    const navigateStage=(stage:CareerStage)=>{
        if(editorBusy)return;
        if(window.location.hash!== '#resume/'+stage) window.history.pushState(window.history.state,'','#resume/'+stage);
        showStage(stage);
    };
    useEffect(()=>{navLock.current=editorBusy;},[editorBusy]);
    useEffect(()=>{
        const restore=()=>{
            if(navLock.current){window.history.replaceState(window.history.state,'','#resume/'+stageRef.current);return;}
            const value=window.location.hash.slice(1);
            const stage=/^resume\/(start|import|editor|review|preview)$/.exec(value)?.[1] as CareerStage|undefined;
            if(stage || !value)showStage(stage??'start');
        };
        restore();window.addEventListener('popstate',restore);
        return ()=>window.removeEventListener('popstate',restore);
    // Setters are stable and permission changes are accounted for separately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    },[reviewAllowed]);
    const [uploadFile,setUploadFile] = useState<File|null>(null);
    const [extracted,setExtracted] = useState<Extracted|null>(null);
    const [uploadError,setUploadError] = useState('');
    const [rows,setRows] = useState<ImportRow[]>([]);
    const [dragging,setDragging] = useState(false);
    const [importStage,setImportStage] = useState<'reading'|'queued'|'running'>('reading');
    const [importMode,setImportMode] = useState<'ai'|'local'>('local');
    const [uploadReference,setUploadReference] = useState<number|null>(null);
    const [useAiExtraction,setUseAiExtraction] = useState(false);
    const [submitConfirm,setSubmitConfirm] = useState(false);
    const [freshDraftOpen, setFreshDraftOpen] = useState(false);
    const freshDraftTrigger = useRef<HTMLButtonElement | null>(null);
    const cancelFreshDraft = useRef<HTMLButtonElement>(null);
    const resumeEditorHeading = useRef<HTMLHeadingElement>(null);
    const inFlight = useRef(false);
    const realDraft = useRef<{fields:ResumeFields; document:ResumeDocument; completed:BuilderGroupId[]; started:BuilderGroupId[]; templateId:string}|null>(null);
    const update = (key: keyof ResumeFields, value: string) => { invalidate('personal');setSuggestionPreview(null); if(key==='summary')setAiSection(old=>old && old!=='analysis' && old.kind==='summary'?null:old); setData(old=>({...old,[key]:value})); setErrors(old=>({...old,[key]:''})); setMessage(''); };
    const reset = () => { setCompleted([]);setStarted([]);selectGroup('personal');setAiSection(null); realDraft.current=null; setData(profile.fields); setCv(profile.document); setVersion(profile.version); setSample(false); setErrors({}); setMessage(''); };
    const openFreshDraft = (event: MouseEvent<HTMLButtonElement>) => {
        if (editorBusy || exporting) return;
        freshDraftTrigger.current = event.currentTarget;
        setFreshDraftOpen(true);
    };
    const replaceWorkingDraft = () => {
        if (editorBusy || exporting) return;
        freshDraftTrigger.current = null;
        setFreshDraftOpen(false);
        reset();
        setReviewField(null);
        setReviewReceipt(null);
        setReviewSource('draft');
        setExportError('');
        navigateStage('editor');
    };
    const save = (action: 'draft'|'submit', advance = false, nextTemplate?:ResumeBuilderTemplate) => {
        if (inFlight.current || sample || suggestionBusy) return;
        setSubmitConfirm(false);
        if(advance && activeGroup==='personal' && !data.name.trim()) {setErrors(old=>({...old,name:'Enter your full name before continuing.'}));document.getElementById('resume-field-name')?.focus();return;}
        const nextCompleted=nextTemplate&&nextTemplate.id!==templateId?[]:advance?[...new Set([...completed,activeGroup])]:completed;
        inFlight.current=true; setBusy(true); setErrors({}); setMessage('');
        router.post(applicationUrl('/dashboard/resume-assistant'), {...data,document:cv,version,action,sync_profile:action==='submit',completed_groups:nextCompleted,template_id:nextTemplate?.id??template.id}, { preserveScroll:true, preserveState: true, onError: messages=>{setErrors(messages);setPickerOpen(false);const key=Object.keys(messages)[0];if(key){const section=key.startsWith('document.')?key.split('.')[1]:'basic';const match=jumpSections.find(s=>s.id===section);selectGroup(match?groupForSection(match.id):'personal');}}, onSuccess:page=>{if(action==='submit'){const updated=page.props.profile as Props['profile'];setData(updated.fields);setCv(updated.document);setVersion(updated.version);setCompleted([]);}else{setCompleted(nextCompleted);if(nextTemplate){setTemplateId(nextTemplate.id);setPickerOpen(false);setSuggestionPreview(null);setAiSection(null);selectGroup('personal');}if(advance&&activeIndex<resumeBuilderGroups.length-1)selectGroup(resumeBuilderGroups[activeIndex+1].id);}setMessage(action==='draft'?'Draft saved for this session.':'Profile submitted.');}, onFinish:()=>{inFlight.current=false;setBusy(false);} });
    };
    useSaveShortcut(()=>{ if (!editorBusy && !sample) save('draft'); });
    const restoreVersion = (content: ResumeHistoryContent, savedAt: string) => {
        if (editorBusy) return;
        // The account email and the profile version always stay current; only résumé content is restored.
        setData(old=>({...old,...content.fields,email:old.email}));
        setCv(normalizeResumeContacts({...profile.document,...content.document},content.fields.name ?? data.name));
        if(content.template_id && templates.some(t=>t.id===content.template_id))setTemplateId(content.template_id);
        setCompleted([]);setStarted([]);selectGroup('personal');setErrors({});setHistoryOpen(false);
        setMessage(`Version from ${savedAt} is open. Choose Save Draft to keep it.`);
    };
    const deleteDraft = () => {
        if (inFlight.current || sample) return;
        inFlight.current=true; setBusy(true); setErrors({});
        router.delete(applicationUrl('/dashboard/resume-assistant/draft'), { preserveScroll:true, preserveState:true,
            onSuccess:()=>{reset();setExportError('');setTemplateId(templates[0].id);setReviewReceipt(null);setReviewField(null);setMessage('Draft deleted. The editor now shows your profile details.');},
            onError:()=>setMessage('The draft could not be deleted. Please try again.'),
            onFinish:()=>{inFlight.current=false;setBusy(false);setDeleteOpen(false);setDeleteFinished(true);} });
    };
    const exportCurrent = async (format: ResumeExportFormat) => {
        if (sample || busy || exportInFlight.current) return;
        exportInFlight.current=true;setExporting(format);setExportError('');
        try { await exportResumeDraft(data,cv,format,template.id,layoutControl.value); }
        catch(error) {setExportError(error instanceof Error?error.message:'Unable to export the résumé.');}
        finally {exportInFlight.current=false;setExporting(null);}
    };
    const selectFile = (files: ArrayLike<File> | null) => {
        if (editorBusy || inFlight.current || !files?.length) return;
        const file=files[0];
        if (files.length!==1 || !/\.(pdf|docx|txt)$/i.test(file.name) || file.size>5*1024*1024 || file.size===0) {setErrors(old=>({...old,upload:'Choose one non-empty PDF, DOCX or TXT file up to 5 MB.'}));return;}
        setErrors(old=>({...old,upload:''}));setExtracted(null);setUploadFile(file);
        void upload(file, useAiExtraction);
    };
    const choose = (event: ChangeEvent<HTMLInputElement>) => {
        selectFile(event.currentTarget.files);event.currentTarget.value='';
    };
    const upload = async (file: File, withAi: boolean) => {
        if (inFlight.current) return;
        inFlight.current=true;setBusy(true);setUploadError('');setUploadReference(null);setImportStage('reading');setImportMode(withAi?'ai':'local');
        const payload=new FormData();payload.append('resume',file);if(withAi){payload.append('use_ai','1');payload.append('ai_consent','1');}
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
            const next:Extracted = {...result, document:normalizeResumeContacts(result.document,result.fields.name)};
            const found=importRows(next.fields,next.document);
            const source=importSource(found);
            const fresh=new Set(resumeImportChoices(source,sample?(realDraft.current?.fields??profile.fields):data,sample?(realDraft.current?.document??profile.document):cv).filter(c=>c.state==='available').map(c=>c.key));
            setRows(found.map(row=>({...row,add:fresh.has(source.keys.get(row.id)??'')})));
            setExtracted(next);
        } catch (error) {setUploadError(error instanceof Error&&error.name==='TimeoutError'?'Import is taking longer than expected. Try again later or import without AI.':error instanceof Error?error.message:'Unable to extract this document.');}
        finally {inFlight.current=false;setBusy(false);}
    };
    const applyExtracted = () => {
        if (!extracted || editorBusy) return;
        setAiSection(null);

        const base=sample?(realDraft.current?.fields??profile.fields):data;
        const baseCv=sample?(realDraft.current?.document??profile.document):cv;
        try {
            const result=applyResumeImportChoices(base,baseCv,importChoices,importSelection);
            setData(result.fields);setCv(normalizeResumeContacts(result.document,result.fields.name));
        } catch (e) {setUploadError(e instanceof Error ? e.message : 'Review the selected items before continuing.');return;}
        setCompleted([]);setStarted([]);selectGroup('personal');if(sample&&realDraft.current)setTemplateId(realDraft.current.templateId);setSample(false);realDraft.current=null;setUploadFile(null);setExtracted(null);setRows([]);setUploadError('');setErrors({});
        setPastedResume('');navigateStage('editor');
        setMessage('Extracted details added to your draft. Review all fields before saving or submitting.');
        document.getElementById('resume-basic')?.scrollIntoView({block:'start'});
    };
    const field = (key:keyof ResumeFields, multiline=false, hint?:string, labelActions?:ReactNode, comparison?:ReactNode) => <FormField key={key} label={labels[key]} htmlFor={`resume-field-${key}`} error={errors[key]} hint={hint} labelActions={labelActions}>
        {comparison?<div id={`resume-field-${key}`} role="group" aria-label={labels[key]}>{comparison}</div>:multiline ? <textarea className="pm-textarea" id={`resume-field-${key}`} rows={4} maxLength={limits[key]} disabled={editorBusy} value={data[key]} aria-invalid={!!errors[key]} aria-describedby={errors[key]?`resume-field-${key}-error`:hint?`resume-field-${key}-hint`:undefined} onChange={event=>update(key,event.target.value)}/> : <input className="pm-input" id={`resume-field-${key}`} type={key==='email'?'email':'text'} maxLength={limits[key]} disabled={editorBusy} readOnly={key==='email'&&!sample} value={data[key]} aria-invalid={!!errors[key]} aria-describedby={errors[key]?`resume-field-${key}-error`:hint?`resume-field-${key}-hint`:undefined} onChange={event=>update(key,event.target.value)}/>}
    </FormField>;
    const suggestSummary = () => canRewrite && <ResumeRewriteActions label="Personal profile summary" disabled={editorBusy||sample||data.summary.trim().length<2} onRewrite={()=>setAiSection({kind:'summary',label:'Professional summary',text:data.summary})} onTailor={()=>setAiSection({kind:'summary',label:'Professional summary',text:data.summary,tailor:true})}/>;
    const applySuggestion = (target: SuggestionTarget, text: string, stayInReview=false) => {
        if (target.kind === 'summary') { if(data.summary!==target.text)return; update('summary',text.slice(0,limits.summary)); }
        else {
            if(cv[target.section][target.index]?.[target.field]!==target.text)return;
            invalidate(groupForSection(target.section));setCv(old=>({...old,[target.section]:old[target.section].map((row,i)=>i===target.index ? {...row,[target.field]:text.slice(0,4000)} : row)}));
            setErrors(old=>({...old,[`document.${target.section}.${target.index}.${target.field}`]:''}));
            setMessage('');
        }
        if (stayInReview) {
            setReviewField(null);setMessage('Résumé draft updated. Your saved profile is unchanged.');
        } else setAiSection(null);
        setSuggestionPreview(null);
    };
    const inlineSuggestion = (target: SuggestionTarget, stayInReview=false) => <ResumeAiReview key={target.kind==='summary'?`summary-${target.tailor?'tailor':'rewrite'}`:`${target.section}-${target.index}-${target.field}-${target.tailor?'tailor':'rewrite'}`}  resumes={[]} features={features} draftOnly bulletComparison={target.kind==='entry'} currentDraft={target.text} cvContext={resumeSuggestionContext(target,data.role,cv,data.summary,Math.max(0,Math.min(features.find(feature=>feature.code==='resume_rewrite')?.max_input_chars??5000,5000)-Array.from(target.text.trim()).length))} initialSection={target.label} initialTailor={target.tailor} maxSuggestionLength={target.kind==='summary'?limits.summary:4000} onBusyChange={setSuggestionBusy} onPreviewSuggestion={stayInReview?undefined:setSuggestionPreview} onKeepOriginal={()=>{if(stayInReview)setReviewField(null);else setAiSection(null);setSuggestionPreview(null);}} onSuggestion={text=>applySuggestion(target,text,stayInReview)}/>;
    const hasExperience = cv.experience.some(row=>Boolean(row.title || row.description));
    const reviewExperiencePanel = canRewrite && <div className="career-experience-review">
        <p className="career-notice" role="note">Review wording without changing names, dates or employers. Add facts only when you can verify them.</p>
        {!hasExperience && <p>No work experience yet. Add an experience in the editor before requesting wording suggestions.</p>}
        {cv.experience.map((row,index)=>row.title || row.description ? <details key={index} className="career-experience-row">
            <summary><span>Experience {index+1}</span><strong>{row.subtitle || row.title || 'Untitled experience'}</strong><small>{[row.subtitle ? row.title : '',row.period].filter(Boolean).join(' · ')}</small></summary>
            <div><h3>Responsibilities and achievements</h3>{row.description ? <p className="career-choice-value">{row.description}</p>:<p>No description added.</p>}
            {reviewField?.kind==='entry' && reviewField.index===index ? inlineSuggestion(reviewField,true) :
                <button type="button" className="career-secondary" disabled={editorBusy || !row.description?.trim()} onClick={()=>setReviewField({ kind:'entry',section:'experience',index,field:'description',label:'Responsibilities',text:row.description??''})}>Review wording</button>}
            </div>
        </details>:null)}
    </div>;
    const stale=version!==profile.version;
    const updateContact=(key:ResumeContactKey,value:string)=>{invalidate('personal');setCv(old=>({...old,[key]:value}));setMessage('');setErrors(old=>({...old,[`document.${key}`]:''}));};
    const previewData=suggestionPreview!==null&&aiSection&&aiSection!=='analysis'&&aiSection.kind==='summary'?{...data,summary:suggestionPreview}:data;
    const previewCvRaw=suggestionPreview!==null&&aiSection&&aiSection!=='analysis'&&aiSection.kind==='entry'?{...cv,[aiSection.section]:cv[aiSection.section].map((row,i)=>i===aiSection.index?{...row,[aiSection.field]:suggestionPreview}:row)}:cv;
    const committedPreviewCv=useMemo(()=>visibleResumeDocument(cv,template),[cv,template]);
    const previewCv=useMemo(()=>previewCvRaw===cv?committedPreviewCv:visibleResumeDocument(previewCvRaw,template),[previewCvRaw,cv,committedPreviewCv,template]);
    const downloadText = () => {
        if(editorBusy || sample) return;
        const url=URL.createObjectURL(new Blob([resumePlainText(data,committedPreviewCv,template)],{type:'text/plain;charset=utf-8'}));
        const link=document.createElement('a');link.href=url;link.download='PMwaypoint-resume.txt';link.click();
        window.setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    const openSample=()=>{setAiSection(null);if(!sample)realDraft.current={fields:data,document:cv,completed,started,templateId};setCompleted([]);setStarted([]);setSample(true);setData({...sampleResume});setCv(sampleDocument());setErrors({});setMessage('');};
    const openPicker=()=>{setAiSection(null);setSuggestionPreview(null);setPickerOpen(true);};
    const source=importSource(rows);
    const importSelection=new Set(rows.filter(row=>row.add).map(row=>source.keys.get(row.id)??''));
    const importChoices=extracted?resumeImportChoices(source,sample?(realDraft.current?.fields??profile.fields):data,sample?(realDraft.current?.document??profile.document):cv):[];
    const planLabel=memberShell?.planName ?? (memberShell?.plan ? memberShell.plan.charAt(0).toUpperCase()+memberShell.plan.slice(1) : '');
    const draftError=exportError||Object.entries(errors).find(([key,value])=>value&&key!=='upload')?.[1]||'';
    const completeGroups=useMemo(()=>resumeCompleteGroups(data, cv, template, completed),[data,cv,template,completed]);
    const openSection=(id:string)=>{navigateStage('editor');window.setTimeout(()=>{const first=resumeBuilderGroups.find(g=>g.id===id)?.sections[0];document.getElementById('resume-'+(id==='personal'?'basic':first))?.scrollIntoView({block:'start',behavior:'smooth'});},100);};
    const editLongSection=(id:string)=>{
        if(editorBusy)return;
        // Already editing: only move the form, so an open AI suggestion stays where it is.
        if(careerView!=='editor'||previewOnly||aiSection==='analysis')navigateStage('editor');
        if(jumpSections.some(s=>s.id===id))setActiveSection(id as BuilderSection);
        window.setTimeout(()=>{
            const node=document.getElementById('resume-'+id);
            // Gliding past many screens takes longer than it helps.
            node?.scrollIntoView({block:'start',behavior:Math.abs(node.getBoundingClientRect().top)<2*window.innerHeight?'smooth':'instant'});
        },previewOnly?100:0);
    };
    const formSections=jumpSections.filter(({id})=>id==='basic'||(id==='summary'?!template.basicFields||template.basicFields.includes('summary'):template.sections.includes(id))).map(({id,label})=>({id,label,filled:id==='basic'?Boolean(data.name.trim()&&data.email.trim()):id==='summary'?Boolean(data.summary.trim()):(cv[id]??[]).some(row=>Object.values(row).some(value=>value?.trim()))}));
    const editing=careerView==='editor';
    const toolbar=<ResumeToolbar hasDraft={Boolean(draft)} templateName={template.name} done={completeGroups.length} total={resumeBuilderGroups.length} missing={resumeBuilderGroups.filter(g=>!completeGroups.includes(g.id)).map(g=>({id:g.id,label:g.label}))} busy={editorBusy || reviewBusy} locked={sample} exporting={exporting==='pdf'} exportDisabled={!!exporting} score={reviewScore} notice={deleteFinished?message:''} error={careerView==='editor'?(previewOnly?'':exportError):draftError} onSection={openSection} onEdit={careerView==='editor'?undefined:()=>navigateStage('editor')} onReview={features.some(f=>f.code==='resume_analyze')?()=>navigateStage('review'):undefined} onTemplate={openPicker} onHistory={()=>setHistoryOpen(true)} onExport={()=>void exportCurrent('pdf')} onDelete={()=>setDeleteOpen(true)}/>;
    return <GrowthLayout mainClassName="wrap pm-career-route-body pm-resume-route-body"><Head title="Resume Builder — PMwaypoint"/>
        <div className={`pm-profile-page pm-resume-workspace pmw-prototype pm-career-surface career-entry${editing?' is-editing':''}`} ref={setWorkspace}>
            <div className="pm-resume-builder">
            {!editing&&<><header className="career-hero"><div><span className="career-tag">Career tools</span><h1>AI Resume Builder</h1><p>Turn your experience into a clear resume you can update any time.</p></div><Link href={applicationUrl('/settings/profile?view=owner')}>My profile</Link></header>
            <nav className="career-nav" aria-label="Resume builder">
                {(['start', 'import'] as const).map(key => <button key={key} type="button" disabled={editorBusy || reviewBusy} aria-current={careerView === key ? 'page' : undefined} onClick={() => {navigateStage(key);}}>{key==='start'?'Start':'Import resume'}</button>)}
            </nav>
            <div className="career-notice" role="note"><b>Your private draft.</b> Review changes before saving. Your public profile is only updated if you choose to submit it.</div>
            <aside className="career-usage" aria-label="Resume Builder usage"><div><strong>{planLabel ? `Resume Builder · ${planLabel} plan` : 'Resume Builder'}</strong><p>{aiUsage ? `${aiUsage.remaining} of ${aiUsage.allocated} AI credits left · Resets ${new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Dhaka'}).format(new Date(aiUsage.resets))}` : 'Building, standard import and export use no AI credits.'}</p></div><div className="career-usage-links"><Link href={applicationUrl('/membership?view=usage')}>AI usage</Link><Link href={applicationUrl('/membership?view=plans')}>Compare plans</Link></div></aside>
            {toolbar}</>}
            {careerView === 'start' ? <>
                <ResumeStartPanel fields={profile.fields} document={profile.document} hasDraft={Boolean(draft)} onEdit={()=>navigateStage('editor')} onImport={()=>navigateStage('import')} onFreshDraft={openFreshDraft} busy={editorBusy || !!exporting}/>
            </> : careerView === 'import' ? (extracted && !busy ? <ResumeImportReview fileName={uploadFile?.name??''} rows={rows} onRows={next=>{setRows(next);setUploadError('');}} choices={importChoices} keys={source.keys} warnings={extracted.warnings} sourceText={extracted.source_text} creditsCharged={extracted.credits_charged} busy={editorBusy} error={uploadError} onApply={applyExtracted} onAnother={()=>{setUploadFile(null);setExtracted(null);setRows([]);setUploadError('');}} onBack={()=>navigateStage('start')}/> : <section className="career-panel career-import-entry" aria-labelledby="career-import-entry">
                <h2 id="career-import-entry">Import a resume</h2><p id="career-file-formats">Readable PDF, DOCX and TXT files up to 5 MB and 30,000 characters. For scanned PDFs, paste text after OCR. Nothing is added to your draft or profile until you approve it.</p>
                {aiExtractionEnabled&&<label className="pm-account-check"><input type="checkbox" checked={useAiExtraction} disabled={editorBusy} onChange={event=>setUseAiExtraction(event.target.checked)}/><span>Organise with AI. By selecting this, you consent to sending extracted résumé text to the configured AI provider. {aiExtractionCreditRate===null?'Uses shared AI credits.':`${aiExtractionCreditRate} ${aiExtractionCreditRate===1?'credit':'credits'} per 1,000 tokens.`}</span></label>}
                {busy&&uploadFile&&<p role="status" className="pm-resume-import-status"><LoaderCircle className="pm-activity-spin" aria-hidden="true"/>{importStage==='queued'?'Waiting for AI':importStage==='running'?'Extracting résumé with AI…':'Reading your document…'}</p>}
                {uploadError&&uploadFile&&<div role="alert" className="pm-error">{uploadError}{uploadReference!==null&&<small> Support reference: #{uploadReference}</small>}{importMode==='ai'&&<button type="button" className="career-secondary" disabled={editorBusy} onClick={()=>void upload(uploadFile,false)}>Import without AI</button>}</div>}
                <div className="career-import-grid">
                <div className={`career-import-source career-dropzone${dragging?' is-dragging':''}`} onDragOver={event=>{event.preventDefault();if(!editorBusy)setDragging(true);}} onDragLeave={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node))setDragging(false);}} onDrop={event=>{event.preventDefault();setDragging(false);selectFile(event.dataTransfer.files);}}>
                <h3>Choose a file</h3><p>Drag and drop it here, or browse.</p>
                <label htmlFor="career-resume-file">Resume file</label>
                <input className="career-file-input" id="career-resume-file" type="file" accept=".pdf,.docx,.txt" disabled={editorBusy} aria-describedby="career-file-formats" onChange={choose}/>
                <div className="career-actions"><button type="button" className="career-secondary" disabled={editorBusy} onClick={()=>{openSample();navigateStage('editor');}}>Try the sample</button></div>
                </div>
                <div className="career-import-source">
                <h3>Or paste resume text</h3>
                <label htmlFor="career-pasted-resume">Resume text</label>
                <textarea id="career-pasted-resume" rows={5} maxLength={30000} disabled={editorBusy} className="pm-textarea" value={pastedResume} onChange={event=>setPastedResume(event.target.value)}/>
                <button type="button" className="career-primary" disabled={editorBusy || pastedResume.trim().length<40} onClick={()=>selectFile([new File([pastedResume.trim()], 'Pasted résumé.txt', {type:'text/plain'})])}>Extract fields</button>
                </div>
                </div>
                {errors.upload && <p role="alert" className="pm-error">{errors.upload}</p>}
                <p>Prefer typing? <button type="button" className="career-textlink" disabled={editorBusy} onClick={()=>navigateStage('editor')}>Enter details manually</button></p>
            </section>) : <>
            <ResumeStudioBar templateName={template.name} saved={Boolean(draft)} locked={sample} busy={editorBusy} exporting={exporting==='pdf'} exportDisabled={!!exporting} onBack={()=>navigateStage('start')} onSave={()=>save('draft')} onTemplate={openPicker} onHistory={()=>setHistoryOpen(true)} onExport={()=>void exportCurrent('pdf')} tabs={<div className="career-nav career-work-tools" role="group" aria-label="Résumé workspace">
                <button type="button" disabled={editorBusy || reviewBusy} aria-current={!previewOnly&&aiSection!=='analysis'?'page':undefined} onClick={()=>navigateStage('editor')}>Edit</button>
                {(canAnalyze || canRewrite) && <button type="button" disabled={editorBusy||sample} aria-current={aiSection==='analysis'?'page':undefined} onClick={()=>navigateStage('review')}>AI Review</button>}
                <button type="button" disabled={editorBusy || reviewBusy} aria-current={previewOnly?'page':undefined} onClick={()=>navigateStage('preview')}>Preview</button>
            </div>}/>
            {exportError&&!previewOnly&&<p className="pm-error" role="alert">{exportError}</p>}
            {sample && <div className="pm-resume-builder-notice" role="status"><Info aria-hidden="true"/>Demo workspace · Fictional sample data. Changes stay in this browser.<button type="button" className="pm-button pm-button-outline" onClick={()=>{setAiSection(null);setData(realDraft.current?.fields??profile.fields);setCv(realDraft.current?.document??profile.document);setCompleted(realDraft.current?.completed??[]);setStarted(realDraft.current?.started??[]);setTemplateId(realDraft.current?.templateId??templateId);realDraft.current=null;setSample(false);setErrors({});setMessage('');}}>Return to my resume</button></div>}
            {stale && !sample && <div className="pm-resume-builder-notice" role="alert">Your saved draft predates a profile update. <button type="button" className="pm-button pm-button-outline" disabled={editorBusy || !!exporting} onClick={openFreshDraft}>Reload profile details</button></div>}
            {previewOnly ? <div className="pm-resume-preview-only career-preview-layout" id="resume-full-preview">
                <aside className="career-panel career-export-panel" aria-labelledby="career-export-heading">
                    <h2 id="career-export-heading">Preview &amp; export</h2><p>Check your draft before sharing.</p>
                    <p><strong>Template:</strong> {template.name}</p>
                    <div className="career-actions">
                        <button type="button" className="career-secondary" disabled={editorBusy} onClick={openPicker}>Choose template</button>
                        <button type="button" className="career-primary" disabled={editorBusy||sample||!!exporting} onClick={()=>void exportCurrent('pdf')}>Print / Save as PDF</button>
                        <button type="button" className="career-secondary" disabled={editorBusy||sample} onClick={downloadText}>Download text</button>
                        <button type="button" className="career-secondary" disabled={editorBusy||sample||!!exporting} onClick={()=>void exportCurrent('word')}>Download Word</button>
                        <button type="button" className="career-secondary" disabled={editorBusy} onClick={()=>navigateStage('editor')}>Back to workspace</button>
                    </div>
                    {exportError&&<p className="pm-error" role="alert">{exportError}</p>}
                    {profileResumeImportsVisible && <Link href={applicationUrl("/settings/profile?tab=imports")} className="pm-resume-suggest">Manage uploaded résumé</Link>}
                </aside>
                <ResumeDraftPreview data={data} document={committedPreviewCv} template={template} fullscreen layout={layoutControl} onSection={editLongSection} onFullscreen={()=>navigateStage('editor')} onWordExport={sample?undefined:()=>exportCurrent('word')} onTemplate={openPicker} onExport={()=>exportCurrent('pdf')} exportDisabled={editorBusy||sample||!!exporting} controlsDisabled={editorBusy}/>
            </div> : <>
                <div className="pm-resume-builder-grid">
                <div className="pm-resume-editor-column">
                {aiSection==='analysis' && !sample ? <section className="career-panel career-review-panel"><div><h2>AI review</h2><p>Review your experience and wording without changing your draft. Verify suggested details before applying them.</p></div>{message.startsWith('Résumé draft updated') && <div className="career-usage career-savebar" role="status"><p>{message}</p><button type="button" className="career-secondary" disabled={editorBusy} onClick={()=>navigateStage('preview')}>View change</button></div>}{reviewExperiencePanel}{canAnalyze && !reviewField && <ResumeAiReview key="analysis" resumes={resumes} features={features} onBusyChange={setReviewBusy} initialReceipt={reviewReceipt} onReceiptChange={setReviewReceipt} reviewRequestKey={reviewRequestKey} initialSource={reviewSource} onSourceChange={setReviewSource} onClose={()=>navigateStage('editor')} currentDraft={resumeAnalysisContext(data,cv,features.find(feature=>feature.code==='resume_analyze')?.max_input_chars??18000)}/>}</section> : <div className="pm-resume-builder-card pm-resume-editor">
                    <div className="career-editor-heading"><h2 ref={resumeEditorHeading} tabIndex={-1}>Edit your resume</h2><p>Same fields as your profile. Your edits are saved in the draft only and appear in the preview.</p><p className="pm-resume-keys">Press Enter for the next field, or Ctrl+S to save the draft.</p></div>
                    <ResumeSectionNav sections={formSections} onSelect={editLongSection}/>
                    <div ref={formScroll} className="pm-resume-form-scroll" onKeyDown={focusNextField} role="region" aria-label="Resume form" onFocusCapture={event=>{const id=(event.target as HTMLElement).closest('.pm-resume-editor-section')?.id.replace('resume-','');if(jumpSections.some(s=>s.id===id))setActiveSection(id as BuilderSection);}}>
                    <>{message.startsWith('Extracted details')&&<p role="status" className="pm-resume-builder-meta">{message}</p>}
                    <EditorSection id="basic" icon={<UserRound aria-hidden="true"/>}><div className="pm-resume-field-grid">{resumeIdentityFields.filter(([key])=>!template.basicFields||template.basicFields.includes(key)||key==='email'||(key==='role'&&template.basicFields.includes('headline'))).map(([key])=>field(key,false,key==='email'?'Change your account email in Edit profile.':key==='location'?'City, Country':undefined))}{contactFields.filter(([key])=>!template.basicFields||template.basicFields.includes(key)||(key==='headline'&&template.basicFields.includes('role'))).map(([key,label])=><FormField key={key} label={label} htmlFor={`resume-contact-${key}`} error={errors[`document.${key}`]}><input id={`resume-contact-${key}`} className="pm-input" maxLength={255} disabled={editorBusy} value={cv[key]??''} onChange={e=>updateContact(key,e.target.value)}/></FormField>)}</div></EditorSection>
                    {(!template.basicFields||template.basicFields.includes('summary'))&&<EditorSection id="summary" icon={<FileText aria-hidden="true"/>}>{field('summary',true,undefined,suggestSummary(),!sample&&aiSection&&aiSection!=='analysis'&&aiSection.kind==='summary'?inlineSuggestion(aiSection):undefined)}</EditorSection>}</>
                    {resumeSections.filter(section=>template.sections.includes(section.id)).map(section=><EditorSection key={section.id} id={section.id} icon={<FileText aria-hidden="true"/>}><ResumeRepeatableSection section={section} hiddenFields={template.hiddenFields[section.id]} rows={cv[section.id]??[]} errors={errors} disabled={editorBusy} suggestionsDisabled={sample} onSuggest={canRewrite?(index,field,label,text,tailor)=>{setSuggestionPreview(null);setAiSection({kind:'entry',section:section.id as ResumeSectionId,index,field,label,text,tailor});}:undefined} renderSuggestion={(index,field)=>!sample&&aiSection&&aiSection!=='analysis'&&aiSection.kind==='entry'&&aiSection.section===section.id&&aiSection.index===index&&aiSection.field===field?inlineSuggestion(aiSection):null} onChange={rows=>{invalidate(groupForSection(section.id));setSuggestionPreview(null);setAiSection(old=>old&&old!=='analysis'&&old.kind==='entry'&&old.section===section.id?null:old);setCv(old=>({...old,[section.id]:rows}));setErrors(old=>Object.fromEntries(Object.entries(old).filter(([key])=>!key.startsWith(`document.${section.id}.`))));setMessage('');}}/></EditorSection>)}
                    {resumeSections.some(section=>!template.sections.includes(section.id))&&<p className="pm-resume-hidden-note">Some sections are hidden by {template.name}. Your information is preserved.</p>}
                    </div>
                    <section className="pm-resume-editor-footer" aria-label="Résumé draft actions"><div>{sample&&<p className="pm-resume-builder-meta">Sample data cannot be saved.</p>}{message&&<p role="status" className="pm-resume-builder-meta">{message}</p>}{Object.entries(errors).filter(([key,value])=>value&&key!=='upload').length>0&&<p role="alert" className="pm-error">{Object.values(errors).find(Boolean)}</p>}</div><div className="pm-resume-builder-actions"><button type="button" className="pm-button" disabled={editorBusy||sample} aria-keyshortcuts="Control+S Meta+S" onClick={()=>save('draft')}>Save Draft</button>{reviewAllowed&&<button type="button" className="pm-button pm-button-outline" disabled={editorBusy} onClick={()=>navigateStage('review')}>{reviewScore !== null ? `AI Score: ${reviewScore}%` : 'Review experience with AI'}</button>}<button type="button" className="pm-button pm-button-outline" disabled={editorBusy||sample||stale} onClick={()=>setSubmitConfirm(true)}>Submit profile</button></div></section>
                </div>}
                </div>
                <aside className="pm-resume-builder-aside career-live-preview" aria-label="Résumé preview and actions">
                    <ResumeDraftPreview data={previewData} document={previewCv} template={template} layout={layoutControl} onSection={editLongSection} activeSection={suggestionPreview!==null&&aiSection&&aiSection!=='analysis'?(aiSection.kind==='summary'?'summary':aiSection.section):activeSection} suggesting={suggestionPreview!==null} onFullscreen={()=>{if(reviewBusy)return;setAiSection(null);setSuggestionPreview(null);editorScroll.current=window.scrollY;setExportError('');navigateStage('preview');}} onExport={()=>exportCurrent('pdf')} exportDisabled={editorBusy||sample||!!exporting} controlsDisabled={editorBusy || reviewBusy}/>
                </aside>
            </div></>}
            </>}
                        </div>
        </div>
        {historyOpen&&<ResumeHistoryDialog onClose={()=>setHistoryOpen(false)} onRestore={(content,savedAt)=>{restoreVersion(content,savedAt);if(careerView!=='editor')navigateStage('editor');}}/>}
        {pickerOpen&&<ResumeTemplatePicker templates={templates} active={template.id} data={data} document={cv} busy={busy} layout={layoutControl} onClose={()=>setPickerOpen(false)} onApply={selected=>{if(selected.id===templateId){setPickerOpen(false);return;}if(sample){setTemplateId(selected.id);setCompleted([]);selectGroup('personal');setPickerOpen(false);}else save('draft',false,selected);}}/>}
        <Dialog open={freshDraftOpen} onOpenChange={setFreshDraftOpen}>
            <DialogContent className="pmw-prototype pm-resume-builder-dialog" onOpenAutoFocus={event=>{event.preventDefault();cancelFreshDraft.current?.focus();}} onCloseAutoFocus={event=>{event.preventDefault();(freshDraftTrigger.current ?? resumeEditorHeading.current)?.focus();}}>
                <DialogHeader><DialogTitle>Start a fresh draft from your profile?</DialogTitle><DialogDescription>This replaces the details currently open in the editor. Your saved draft stays as it is until you save, and your profile will not change.</DialogDescription></DialogHeader>
                <div className="pm-resume-builder-actions"><button ref={cancelFreshDraft} type="button" className="pm-button pm-button-outline" onClick={()=>setFreshDraftOpen(false)}>Cancel</button><button type="button" className="pm-button" disabled={editorBusy || !!exporting} onClick={replaceWorkingDraft}>Replace draft</button></div>
            </DialogContent>
        </Dialog>
        <Dialog open={deleteOpen} onOpenChange={open=>{if(!busy)setDeleteOpen(open);}}><DialogContent className="pmw-prototype pm-resume-builder-dialog"><DialogHeader><DialogTitle>Delete your résumé draft?</DialogTitle><DialogDescription>This permanently removes your saved draft and its history. Your profile and uploaded files are not changed. This cannot be undone.</DialogDescription></DialogHeader><div className="pm-resume-builder-actions"><button type="button" className="pm-button pm-button-outline" disabled={busy} onClick={()=>setDeleteOpen(false)}>Cancel</button><button type="button" className="pm-button" disabled={busy} onClick={deleteDraft}>{busy?'Deleting…':'Delete draft'}</button></div></DialogContent></Dialog>
        <Dialog open={submitConfirm} onOpenChange={setSubmitConfirm}><DialogContent className="pm-resume-builder-dialog"><DialogHeader><DialogTitle>Submit profile</DialogTitle><DialogDescription>Apply the reviewed résumé to your profile Overview and Edit profile, and save the complete CV privately. Matching entries are updated and new entries added; existing records and verified credentials are preserved. This includes reviewed draft fields hidden by the selected template. Your existing profile visibility settings apply to the imported fields.</DialogDescription></DialogHeader><div className="pm-resume-builder-actions"><button type="button" className="pm-button pm-button-outline" onClick={()=>setSubmitConfirm(false)}>Cancel</button><button type="button" className="pm-button" disabled={busy||sample||stale} onClick={()=>save('submit')}>Submit profile</button></div></DialogContent></Dialog>
    </GrowthLayout>;
}
