import { Link } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { AdminChoice } from '@/components/admin/AdminChoice';

type Option = {value:string;label:string;disabled?:boolean;missing_prices?:string[]};
type Key = {id:number|string;name:string;suffix:string;provider:string;provider_id:number|string};
type Data = {model:string;size:string;credential_id:string;status:string;models:Option[];credentials:Key[]};
const endpoint='/admin/ai/workspace/image-connection';
export function EditorialImageConnectionPicker({onSaved}:{onSaved?:()=>void} = {}) {
    const [data,setData]=useState<Data|null>(null);
    const [model,setModel]=useState('');
    const [size,setSize]=useState('1536x1024');
    const [key,setKey]=useState('');
    const [provider,setProvider]=useState('');
    const [busy,setBusy]=useState(false);
    const [error,setError]=useState('');
    const [notice,setNotice]=useState('');
    async function load() {
        const res=await fetch(endpoint,{headers:{Accept:'application/json'},credentials:'same-origin'});
        if(!res.ok)throw new Error('Unable to load image connection.');
        const next:Data=await res.json();
        setData(next);setSize(next.size);setModel(next.models.some(m=>m.value===next.model)?next.model:'');setKey(next.credential_id);setProvider(String(next.credentials.find(k=>String(k.id)===next.credential_id)?.provider_id??next.credentials[0]?.provider_id??''));
    }
    useEffect(()=>{void load().catch(e=>setError(e.message));},[]);
    async function save() {
        if(!data||busy)return;
        setBusy(true);setError('');setNotice('');
        try {
            const res=await fetch(endpoint,{method:'PUT',credentials:'same-origin',headers:{Accept:'application/json','Content-Type':'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content??''},body:JSON.stringify({model,size,expected_size:data.size,credential_id:Number(key),expected_model:data.model,expected_credential_id:data.credential_id?Number(data.credential_id):null})});
            const result=await res.json().catch(()=>({}));
            if(!res.ok)throw new Error(Object.values(result.errors??{}).flat().join(' · ')||result.message||`Image connection failed (${res.status}).`);
            await load();setNotice(result.message);onSaved?.();
        }catch(e){setError(e instanceof Error?e.message:'Image connection failed.');}finally{setBusy(false);}
    }
    const selectedOption=data?.models.find(option=>option.value===model);
    const pricedCount=data?.models.filter(m=>!m.disabled).length??0;
    const providers=Array.from(new Map((data?.credentials??[]).map(k=>[String(k.provider_id),{value:String(k.provider_id),label:k.provider}])).values());
    return <div className="pm-dc-form">
        {error&&<p role="alert" className="pm-admin-error">{error}</p>}{notice&&<p role="status" className="pm-admin-notice pm-admin-notice-success">{notice}</p>}
        {!data&&!error&&<p role="status">Loading image connection…</p>}
        {data&&<><small>Status: {data.status} · Shared with Career Trends</small><div className="pm-admin-field-grid">
            <AdminChoice id="editorial-image-provider" label="Provider" value={provider} options={providers} disabled={busy} onChange={v=>{setProvider(v);setKey('');}}/>
            <AdminChoice id="editorial-image-model" label="Image model" value={model} options={data.models.map(option=>({...option,disabled:false}))} disabled={busy} onChange={setModel}/>
            <AdminChoice id="editorial-image-size" label="Image aspect ratio" value={size} options={[{value:"1536x1024",label:"Landscape · 3:2"},{value:"1024x1024",label:"Square · 1:1"},{value:"1024x1536",label:"Portrait · 2:3"}]} disabled={busy} onChange={setSize}/>
            <AdminChoice id="editorial-image-key" label="API credential" value={key} options={data.credentials.filter(k=>String(k.provider_id)===provider).map(k=>({value:String(k.id),label:`${k.name} · ••••${k.suffix}`}))} disabled={busy} onChange={setKey}/>
        </div>{!!selectedOption?.missing_prices?.length&&<p role="status" className="pm-admin-error">Set a current price for {selectedOption.missing_prices.join(', ')} in <Link href="/admin/ai/workspace/models">Models &amp; prices</Link> before testing. </p>}<small className="pm-admin-hint">For restricted OpenAI keys, enable Write access to the appropriate endpoint and image generation where required. <a href="https://platform.openai.com/api-keys" target="_blank" rel="noopener noreferrer">OpenAI API key permissions</a>.</small><small className="pm-admin-hint">Provider-managed image tools may incur additional charges; their budget hold is recorded as an estimate.</small><small className="pm-admin-hint">{data.models.length ? `${data.models.length} image models · ${pricedCount} ready for connection testing${pricedCount<data.models.length ? ` · ${data.models.length-pricedCount} require pricing` : ''}` : 'No active image models. Add or activate models in Models & prices.'}</small><div className="pm-admin-editor-actions"><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={busy||!data.credentials.some(k=>String(k.id)===key)||!data.models.some(m=>m.value===model&&!m.disabled)} onClick={()=>void save()}>{busy?'Testing…':'Test & save connection'}</button><Link className="pm-admin-button" href="/admin/ai/workspace/keys?slot=editorial_image_api_key">Manage API keys</Link><Link className="pm-admin-button" href="/admin/ai/workspace/models">Models &amp; prices</Link></div></>}
    </div>;
}
