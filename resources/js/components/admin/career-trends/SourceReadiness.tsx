import { useState, type ReactNode } from 'react';
import { Plug } from 'lucide-react';
import { applicationUrl } from '@/lib/application-url';
import { AdminChoice } from '@/components/admin/AdminChoice';

type Readiness = {available:number;minimum:number;automatic_research:boolean;research_configured:boolean;lookback_days:number;evidence_mode?:'stored'|'live'|'unconfigured'};
export function SourceReadiness({savedFeedUrls=[],disabled=false,actions,status}: {savedFeedUrls?:string[];disabled?:boolean;actions?:ReactNode;status?:ReactNode}) {
    const [busy,setBusy] = useState(false);
    const [url,setUrl] = useState('');
    const [result,setResult] = useState('');
    const [error,setError] = useState('');
    async function check() {
        if (busy || disabled) return;
        const selectedUrl = savedFeedUrls.includes(url) ? url : '';
        setBusy(true); setError(''); setResult('');
        try {
            const response = await fetch(applicationUrl(`/admin/ai/insights/drafts/${selectedUrl?'source-test':'source-readiness'}`), {credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json',...(selectedUrl?{'Content-Type':'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content??''}:{})},...(selectedUrl?{method:'POST',body:JSON.stringify({url:selectedUrl})}:{})});
            const data=await response.json();
            if (!response.ok) throw new Error(data.message??'Unable to check the source. Please try again.');
            if(selectedUrl) setResult(`Feed connected. ${data.eligible} eligible items found.`);
            else {const value=data as Readiness;setResult(`${value.available} eligible stored sources / ${value.minimum} required · ${value.lookback_days}-day freshness · ${value.evidence_mode==='stored'?'Stored evidence only; live search unavailable for this writer':value.research_configured?'Live research configured':'Live research not configured'}`);}
        } catch (failure) {setError(failure instanceof Error ? failure.message : 'Source check failed.');}
        finally {setBusy(false);}
    }
    return <><section className="pm-admin-panel pm-dc-stack pm-insight-source-test">
        {savedFeedUrls.length>0&&<AdminChoice id="insight-test-feed" label="Connection to test" options={[{value:'policy',label:'Saved source policy'},...savedFeedUrls.map(value=>({value,label:value}))]} value={savedFeedUrls.includes(url)?url:'policy'} onChange={value=>{setUrl(value==='policy'?'':value);setResult('');setError('');}}/>}
        <p className="pm-admin-hint">{disabled?'Save changes before testing.':savedFeedUrls.length?'Select a saved feed for a live test, or check stored evidence readiness.':'Test Connection checks the saved evidence policy and AI research configuration.'}</p>
        {result&&<p role="status" className="pm-admin-hint">{result}</p>}{error&&<p className="pm-admin-error" role="alert">{error}</p>}
        </section><div className="pm-trend-setup-savebar pm-insight-source-footer">{status}<div className="pm-career-settings-actions"><button className="pm-admin-button" type="button" disabled={busy||disabled} onClick={()=>void check()}><Plug size={16}/>{busy?'Checking…':'Test Connection'}</button>{actions}</div></div>
    </>;
}
