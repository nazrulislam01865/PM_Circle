import { applicationUrl } from '@/lib/application-url';
import { requestKey as newRequestKey } from '@/lib/request-key';
import { Link, usePage } from '@inertiajs/react';
import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { FormField } from '@/components/pm/FormField';
import { CheckCircle2, CircleAlert, LoaderCircle, Sparkles } from 'lucide-react';
import { PMDropdown } from '@/components/pm/PMDropdown';

import { resumeReviewMessage, resumeReviewPending, resumeReviewSections } from './resumeReviewPresentation';

export type ResumeReviewReceipt = {request_id: string; status: string; code?: string; message?: string; credits_charged?: number; result?: Record<string, string | string[]>};
export type ResumeAiProps = {resumes: {id:number; original_name:string}[]; features: {code:string; credits:number; max_input_chars?:number; credit_rate?:number; credit_hold_overhead?:number}[]};
export function ResumeAiReview({resumes, features, initialSection = '', onSuggestion, currentDraft, draftOnly = false, cvContext = '', onKeepOriginal, onBusyChange, maxSuggestionLength = 4000, onClose, initialReceipt, onReceiptChange, reviewRequestKey, initialSource, onSourceChange}: ResumeAiProps & {initialSection?: string; onSuggestion?: (text: string) => void; currentDraft?: string; draftOnly?: boolean; cvContext?: string; onKeepOriginal?: () => void; onBusyChange?: (busy: boolean) => void; maxSuggestionLength?: number; onClose?: () => void; initialReceipt?: ResumeReviewReceipt | null; onReceiptChange?: (receipt: ResumeReviewReceipt | null) => void; reviewRequestKey?: RefObject<string | null>; initialSource?: string; onSourceChange?: (source: string) => void}) {
    const { profileResumeImportsVisible } = usePage<{ profileResumeImportsVisible?: boolean }>().props;
    const [resume,setResume]=useState(initialSource ?? (currentDraft!==undefined?'draft':String(resumes[0]?.id ?? '')));
    const [feature]=useState(initialSection && features.some(f => f.code === 'resume_rewrite') ? 'resume_rewrite' : features.find(f=>f.code==='resume_analyze')?.code ?? features[0]?.code ?? '');
    const [section]=useState(initialSection); const [consent,setConsent]=useState(false);
    const [receipt,setReceipt]=useState<ResumeReviewReceipt|null>(initialReceipt ?? null); const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
    const comparisonId = useId();
    const [editedSuggestion, setEditedSuggestion] = useState<string | null>(null);
    const submitting=useRef(false); const localRequestKey=useRef<string|null>(null); const requestKey=reviewRequestKey ?? localRequestKey;
    const available=initialSection?features.filter(f=>f.code==='resume_rewrite'):features.filter(f=>f.code==='resume_analyze');
    const selected=available.find(f=>f.code===feature);
    const inputLimit = Math.min(selected?.max_input_chars ?? 5000, 5000);
    const metered = feature === 'resume_rewrite' && selected?.credit_rate !== undefined && selected.credit_hold_overhead !== undefined;
    // The server recomputes the hold from the authorized context. This is only the consent ceiling.
    const contextBytes = !metered ? 0 : resume === 'draft' ? new TextEncoder().encode(JSON.stringify([(currentDraft ?? '').trim(), cvContext.trim()]).replace(/\//g, '\\/').replace(/\u2028|\u2029/g, '\\u2028')).length : 30000;
    const acceptedMax = metered ? Math.min(100000, Math.ceil(((selected?.credit_hold_overhead ?? 0) + 512 + contextBytes) * (selected?.credit_rate ?? 0) / 1000)) : (selected?.credits ?? 0);
    const [consentedContext, setConsentedContext] = useState<string | null>(null);
    const [submittedContext, setSubmittedContext] = useState<string | null>(null);
    const approved = draftOnly ? consentedContext === cvContext : consent;
    const retryContext = useRef<string | null>(null);
    const retryContextChanged = draftOnly && requestKey.current !== null && retryContext.current !== cvContext;
    const inputTooLong = draftOnly && Array.from((currentDraft ?? '').trim()).length + Array.from(cvContext.trim()).length > inputLimit;
    const pending=Boolean(receipt && resumeReviewPending(receipt.status));
    const [pollCycle, setPollCycle] = useState(0);
    const [pollPaused, setPollPaused] = useState(false);
    const waiting = busy || (draftOnly && (pending || Boolean(receipt?.status === 'completed' && !receipt.result)));
    useEffect(() => { onBusyChange?.(waiting); return () => onBusyChange?.(false); }, [waiting, onBusyChange]);
    useEffect(() => { onReceiptChange?.(receipt); }, [receipt, onReceiptChange]);
    const needsResult = (receipt?.status === 'completed' && !receipt.result) || (Boolean(receipt && ['failed','cancelled'].includes(receipt.status)) && receipt?.code === undefined);
    const shouldPoll = pending || needsResult;
    useEffect(() => {
        if (!shouldPoll || !receipt || pollPaused) return;
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        let polls = 0;
        let failures = 0;
        const poll = async () => {
            try {
                const response = await fetch(applicationUrl(`/ai/requests/${receipt.request_id}`), {headers:{Accept:'application/json'}, cache:'no-store', signal:AbortSignal.any([controller.signal, AbortSignal.timeout(12000)])});
                if (!response.ok) {
                    if ([401,403,404,419].includes(response.status)) {setError('Review status is unavailable. Sign in again or check your AI usage.'); setPollPaused(true); return;}
                    throw new Error('Status temporarily unavailable');
                }
                const data: ResumeReviewReceipt = await response.json();
                if (controller.signal.aborted) return;
                if (data.request_id !== receipt.request_id) throw new Error('Invalid status response');
                setReceipt(data); setError(''); failures = 0;
                if (!resumeReviewPending(data.status) && !(data.status === 'completed' && !data.result)) return;
                if (data.status === 'provider_status_unknown' || ++polls >= 60) {setPollPaused(true); return;}
                timer = setTimeout(poll, 2500);
            } catch {
                if (controller.signal.aborted) return;
                if (++failures >= 5) {setError('We could not refresh the review. Check status to reconnect without starting another request.'); setPollPaused(true); return;}
                timer = setTimeout(poll, Math.min(10000, 2000 * failures));
            }
        };
        timer = setTimeout(poll, 800);
        return () => {controller.abort(); clearTimeout(timer);};
    }, [receipt?.request_id, shouldPoll, pollCycle, pollPaused]);
    const check = () => { if (!receipt || busy) return; setError(''); setPollPaused(false); setPollCycle(value=>value+1); };
    const submit=async()=>{if(submitting.current||!selected||!resume||!approved||shouldPoll||inputTooLong||retryContextChanged)return;submitting.current=true;setBusy(true);setError('');setReceipt(null);setPollPaused(false);setEditedSuggestion(null);if(draftOnly)setSubmittedContext(cvContext);try{if (requestKey.current === null) { requestKey.current = newRequestKey(); retryContext.current = cvContext; }const r=await fetch(applicationUrl('/ai/requests'),{method:'POST',signal:AbortSignal.timeout(75000),headers:{Accept:'application/json','Content-Type':'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content??''},body:JSON.stringify({client_request_key:requestKey.current,feature,subject:{...(resume==='draft'?{draft:true}:{resume_id:Number(resume)}),...(feature==='resume_rewrite'?{section}: {}),...(draftOnly && feature==='resume_rewrite' && cvContext.trim()?{resume_context:cvContext.trim()}: {})},...(resume==='draft'?{message:draftOnly ? (currentDraft ?? '').trim() : Array.from(currentDraft??'').slice(0,Math.min(selected.max_input_chars??18000,feature==='resume_rewrite'?5000:18000)).join('')}:{}),consent:approved,accepted_max_credits:acceptedMax,...(metered?{accepted_credit_rate:selected.credit_rate}:{})})});if(!r.headers.get('content-type')?.includes('application/json')){if([401,419].includes(r.status))throw new Error('Your session has expired. Sign in again to continue.');throw new Error('The review service did not return a usable response. Try again to check the same request.');}const data=await r.json();if(!r.ok){if(r.status<500)requestKey.current=null;throw new Error(data.code ? resumeReviewMessage(data.code, data.message) : (data.message??'Unable to start the review.'));}requestKey.current=null;setReceipt(data);}catch(e){setError(e instanceof Error && e.name !== 'TimeoutError' && e.name !== 'AbortError' && !(e instanceof TypeError) ? e.message : 'The connection was interrupted. Try again to check the same request.');}finally{submitting.current=false;setBusy(false);}};
    if (draftOnly) {
        const result = receipt?.status === 'completed' && typeof receipt.result?.suggested_text === 'string' ? receipt.result.suggested_text : null;
        const suggested = editedSuggestion ?? result ?? '';
        const reason = typeof receipt?.result?.reason === 'string' ? receipt.result.reason : '';
        const ideas = reason.split(/\r?\n/).map(line => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean);
        const unchanged = result !== null && suggested.trim().replace(/[ \t]+/g, ' ').toLowerCase() === (currentDraft ?? '').trim().replace(/[ \t]+/g, ' ').toLowerCase();
        const contextChanged = result !== null && submittedContext !== cvContext;
        const waitingForResult = (receipt?.status === 'completed' && result === null) || needsResult;
        const creditLabel = !selected ? '' : metered ? ` · up to ${acceptedMax} ${acceptedMax === 1 ? 'credit' : 'credits'}` : ` · ${selected.credits} ${selected.credits === 1 ? 'credit' : 'credits'} max`;
        const canGenerate = Boolean(selected && approved && !busy && !shouldPoll && !waitingForResult && !inputTooLong && !retryContextChanged && (currentDraft ?? '').trim().length >= 2);
        return <section className="pm-resume-inline-suggestion" aria-labelledby={`${comparisonId}-title`}>
            <div className="pm-resume-builder-row"><h4 id={`${comparisonId}-title`}>Review suggested wording</h4><span className="pm-resume-inline-label">AI suggestion</span></div>
            <div className="pm-resume-field-grid">
                <FormField label="Your wording" htmlFor={`${comparisonId}-original`}><textarea className="pm-textarea" id={`${comparisonId}-original`} rows={5} readOnly value={currentDraft ?? ''}/></FormField>
                <FormField label="Suggested wording" htmlFor={`${comparisonId}-suggested`}><textarea className="pm-textarea" id={`${comparisonId}-suggested`} rows={5} value={suggested} maxLength={maxSuggestionLength} readOnly={result === null || busy || Boolean(pending)} onChange={e=>setEditedSuggestion(e.target.value)} placeholder={busy || pending ? 'Generating suggestion…' : 'Your AI suggestion will appear here.'}/></FormField>
            </div>
            {!selected ? <p className="pm-resume-builder-meta">AI writing suggestions are not available for your current membership or configuration.</p> : <>
                {(!approved || result === null) && <label className="pm-account-check pm-resume-consent"><input type="checkbox" checked={approved} disabled={busy || Boolean(pending)} onChange={e=>setConsentedContext(e.target.checked ? cvContext : null)}/><span>I agree to send the selected field and relevant information from my CV draft to the AI provider.</span></label>}
            </>}
            {retryContextChanged && <p role="alert" className="pm-error">Restore the previous CV context before retrying the pending request.</p>}
            {inputTooLong && <p role="alert" className="pm-error">The selected field exceeds the AI input limit. Shorten it before requesting a suggestion.</p>}
            {result !== null && suggested.length > maxSuggestionLength && <p role="alert" className="pm-error">Shorten the suggested wording to {maxSuggestionLength} characters before applying it.</p>}
            {metered && receipt?.status === 'completed' && typeof receipt.credits_charged === 'number' && <p className="pm-resume-builder-meta">{receipt.credits_charged} {receipt.credits_charged === 1 ? 'credit' : 'credits'} used.</p>}
            {contextChanged && <p role="status" className="pm-resume-builder-meta">Your CV has changed. Regenerate to review an updated suggestion.</p>}
            {unchanged && <p className="pm-resume-builder-meta">There is not enough evidence for a substantive wording change. Review the improvement ideas below and add any details you can verify.</p>}
            {ideas.length > 0 && <div className="pm-resume-improvement-ideas"><h4>Ways to strengthen this section</h4><ul className="pm-resume-builder-meta">{ideas.map((idea,index)=><li key={index}>{idea}</li>)}</ul><p className="pm-resume-builder-meta">Add new facts only when you can verify them. These ideas are not inserted into your résumé.</p></div>}
            {receipt && (pending || waitingForResult) && <p role="status" className="pm-resume-builder-meta">{waitingForResult?'The review is ready. Retrieve the suggestion.':receipt.status === 'provider_status_unknown' ? 'The previous request is being reconciled. Check status without another charge.' : 'Generating your suggestion. Status updates automatically.'}</p>}
            {receipt && ['failed','cancelled'].includes(receipt.status) && <p role="alert" className="pm-error">{resumeReviewMessage(receipt.code, receipt.message)}</p>}
            {error && <p role="alert" className="pm-error">{error}</p>}
            {pending && <p className="pm-resume-builder-meta">Keeping your original wording does not cancel a request already submitted.</p>}
            <div className="pm-resume-builder-actions">
                {result !== null ? <button type="button" className="pm-button" disabled={busy || contextChanged || unchanged || !suggested.trim() || suggested.length > maxSuggestionLength} onClick={()=>onSuggestion?.(suggested)}>Apply suggestion</button> : <button type="button" className="pm-button" disabled={!canGenerate} onClick={submit}>{busy?'Working…':pending?'Generating…':`Generate suggestion${creditLabel}`}</button>}
                <button type="button" className="pm-button pm-button-outline" disabled={busy} onClick={onKeepOriginal}>Keep original</button>
                {result !== null && <button type="button" className="pm-resume-suggest" disabled={!canGenerate} onClick={submit}>Regenerate{creditLabel}</button>}
                {(pending || waitingForResult) && <button type="button" className="pm-resume-suggest" disabled={busy} onClick={check}>Check status</button>}
            </div>
        </section>;
    }
    const completed = receipt?.status === 'completed' && Boolean(receipt.result);
    const failed = !needsResult && (receipt?.status === 'failed' || receipt?.status === 'cancelled');
    const locked = busy || shouldPoll;
    const canSubmit = Boolean(selected && resume && approved && !locked && (feature !== 'resume_rewrite' || section.trim()));
    return <section className="pm-resume-analysis-panel">
        <div className="pm-resume-analysis-body">
            {(!resumes.length && currentDraft === undefined) ? <p>No résumé is available for review.</p> : !available.length ? <p>AI résumé review is not currently available.</p> : <>
                {!completed && <div className="pm-resume-analysis-form">
                    <FormField label="Résumé" htmlFor={`${comparisonId}-resume`}><PMDropdown required id={`${comparisonId}-resume`} value={resume} onValueChange={v=>{setResume(v);onSourceChange?.(v);setConsent(false);setReceipt(null);setError('');requestKey.current=null;}} disabled={locked || requestKey.current!==null} options={[...(currentDraft!==undefined?[{value:'draft',label:'Current résumé draft'}]:[]),...resumes.map(r=>({value:String(r.id),label:r.original_name}))]} placeholder="Choose a résumé"/></FormField>
                    <div className="pm-resume-analysis-type"><Sparkles aria-hidden="true"/><div><strong>Résumé analysis</strong><p>Strengths, practical improvements and role alignment.</p></div></div>
                    <label className="pm-account-check pm-resume-consent"><input type="checkbox" checked={consent} disabled={locked} onChange={e=>setConsent(e.target.checked)}/><span>I agree to send résumé content to the configured AI provider for review.</span></label>
                    <p className="pm-resume-builder-meta">{resume==='draft'?'Dedicated contact fields are excluded from the current draft review.':'A bounded excerpt of your selected résumé is sent for review.'} Your saved profile is not changed.</p>
                    <p className="pm-resume-builder-meta">Maximum cost: {acceptedMax} AI {acceptedMax===1?'credit':'credits'}.</p>
                </div>}
                {locked && <div className="pm-resume-analysis-state" role="status"><LoaderCircle className={receipt?.status==='provider_status_unknown'||pollPaused?'':'animate-spin'} aria-hidden="true"/><div><strong>{receipt?.status==='provider_status_unknown'?'Previous request under review':receipt?.status==='queued'||receipt?.status==='reserved'?'Review queued':needsResult?'Retrieving your review status':busy?'Starting review':'Reviewing your résumé'}</strong><p>{receipt?.status==='provider_status_unknown'?'The provider outcome is uncertain. Check status without starting another request.':pollPaused?'Status updates are paused. Check status to reconnect.':'Status updates automatically. You can close and reopen this review while it runs.'}</p></div></div>}
                {failed && <div className="pm-resume-analysis-state is-error" role="alert"><CircleAlert aria-hidden="true"/><div><strong>Review could not finish</strong><p>{resumeReviewMessage(receipt?.code, receipt?.message)}</p>{receipt?.credits_charged===0&&<p>No AI credits were charged for this review.</p>}{receipt?.request_id&&<small>Reference: {receipt.request_id}</small>}</div></div>}
                {error && <div className="pm-resume-analysis-state is-error" role="alert"><CircleAlert aria-hidden="true"/><p>{error}</p></div>}
                {completed && <div className="pm-resume-analysis-results" aria-live="polite">
                    <div className="pm-resume-analysis-state is-success"><CheckCircle2 aria-hidden="true"/><div><strong>Review complete</strong><p>{typeof receipt?.credits_charged==='number'?`${receipt.credits_charged} AI ${receipt.credits_charged===1?'credit':'credits'} used. `:''}These suggestions refer to the résumé at the time of review. Check them against your original CV.</p></div></div>
                    {resumeReviewSections(receipt?.result).map(({key,title,value})=><section className="pm-resume-analysis-result" key={key}><h4>{title}</h4>{Array.isArray(value)?<ul>{value.map((item,i)=><li key={i}>{item}</li>)}</ul>:<p>{value}</p>}</section>)}
                </div>}
            </>}
            {profileResumeImportsVisible && !locked && !completed && <Link className="pm-account-inline-link" href={applicationUrl("/settings/profile?tab=imports")}>Manage résumé imports</Link>}
        </div>
        <div className="pm-resume-analysis-actions">
            {onClose && <button type="button" className="pm-button pm-button-outline" disabled={busy} onClick={onClose}>{completed?'Done':shouldPoll?'Close':'Cancel'}</button>}
            {shouldPoll ? <button type="button" className="pm-button pm-button-outline" disabled={busy} onClick={check}>Check status</button> : completed ? <button type="button" className="pm-button pm-button-outline" onClick={()=>{setReceipt(null);setConsent(false);setError('');}}>New review</button> : <button type="button" className="pm-button" disabled={!canSubmit} onClick={submit}>{busy?'Starting…':failed?'Try again':'Run AI review'}</button>}
        </div>
    </section>;
}
