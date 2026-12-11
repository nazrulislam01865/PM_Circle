import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { ConnectionNotice, ConnectionStatus, type ConnectionDisplay } from './ConnectionControls';
import { Panel } from './SettingsShared';
import { editDimensions, ratioFor, sameRatio, sizeForRatio } from './editorialImageDimensions.mjs';

type Option = {value:string;label:string;disabled?:boolean;missing_prices?:string[];custom_size?:boolean};
type Key = {id:number|string;name:string;suffix:string;provider:string;provider_id:number|string;slot:string;can_move_to_image:boolean};
type Data = {connection?:ConnectionDisplay; model:string;size:string;credential_id:string;status:string;models:Option[];credentials:Key[];ratio_presets:Option[];standard_sizes:string[]};
const endpoint='/admin/ai/workspace/image-connection';
function sizeError(size:string, customAllowed:boolean, standardSizes:string[]) {
    if(standardSizes.includes(size))return '';
    if(!/^[1-9][0-9]{0,3}x[1-9][0-9]{0,3}$/.test(size))return 'Enter positive whole-number width and height.';
    const [width,height]=size.split('x').map(Number);
    if(width>3840||height>3840||width%16||height%16||Math.max(width,height)>3*Math.min(width,height)||width*height<655360||width*height>8294400)return 'Use multiples of 16, up to 3840 px per edge, a ratio of 1:3 to 3:1, and 655,360–8,294,400 total pixels.';
    return customAllowed?'':'This model supports only the three standard sizes.';
}
export function EditorialImageConnectionPicker({onSaved,initialCredentialId,sharedWith="Career Trends",title="Image generation connection"}:{onSaved?:()=>void;initialCredentialId?:string;sharedWith?:string;title?:string} = {}) {
    const [data,setData]=useState<Data|null>(null);
    const [model,setModel]=useState('');
    const [size,setSize]=useState('');
    const [ratio,setRatio]=useState('custom');
    const [key,setKey]=useState('');
    const [provider,setProvider]=useState('');
    const [moveToImage,setMoveToImage]=useState(false);
    const [busy,setBusy]=useState(false);
    const [error,setError]=useState('');
    const [notice,setNotice]=useState('');
    async function load(preferredCredentialId?:string) {
        const res=await fetch(applicationUrl(endpoint),{headers:{Accept:'application/json'},credentials:'same-origin'});
        if(!res.ok)throw new Error('Unable to load image connection.');
        const next:Data=await res.json();
        const preferred = next.credentials.find(k=>String(k.id)===preferredCredentialId);
        const selectedKey = preferred ? String(preferred.id) : next.credential_id;
        setMoveToImage(next.credentials.find(k=>String(k.id)===selectedKey)?.can_move_to_image===true);
        setData(next);setSize(next.size);setRatio(ratioFor(next.size,next.ratio_presets??[]));setModel(next.models.some(m=>m.value===next.model)?next.model:'');setKey(selectedKey);setProvider(String(next.credentials.find(k=>String(k.id)===selectedKey)?.provider_id??next.credentials[0]?.provider_id??''));
    }
    useEffect(()=>{void load(initialCredentialId).catch(e=>setError(e.message));},[initialCredentialId]);
    async function save() {
        if(!data||busy||dimensionError)return;
        setBusy(true);setError('');setNotice('');
        try {
            const res=await fetch(applicationUrl(endpoint),{method:'PUT',credentials:'same-origin',headers:{Accept:'application/json','Content-Type':'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content??''},body:JSON.stringify({model,size,ratio,expected_size:data.size,credential_id:Number(key),expected_model:data.model,expected_credential_id:data.credential_id?Number(data.credential_id):null,move_to_image:moveToImage})});
            const result=await res.json().catch(()=>({}));
            if(!res.ok)throw new Error(Object.values(result.errors??{}).flat().join(' · ')||result.message||`Image connection failed (${res.status}).`);
            await load();setNotice(result.message);onSaved?.();
        }catch(e){
            setError(e instanceof Error?e.message:'Image connection failed.');
            try {
                const response=await fetch(applicationUrl(endpoint),{headers:{Accept:'application/json'},credentials:'same-origin'});
                if(response.ok){const latest:Data=await response.json();setData(previous=>previous?{...previous,status:latest.status,connection:latest.connection}:previous);}
            } catch { /* Keep the original test error and existing draft. */ }
        }finally{setBusy(false);}
    }
    const selectedKey=data?.credentials.find(k=>String(k.id)===key);
    const selectedOption=data?.models.find(option=>option.value===model);
    const customAllowed=selectedOption?.custom_size===true;
    const presets=data?.ratio_presets??[];
    const standardSizes=data?.standard_sizes??[];
    const dimensionError=ratio!=='custom'&&/^(?:[1-9][0-9]*x|x[1-9][0-9]*)$/.test(size)
        ? 'Enter a dimension that gives whole-number pixels at the selected ratio, or choose Custom ratio.'
        : sizeError(size,customAllowed,standardSizes) || (ratio!=='custom'&&!sameRatio(size,ratio) ? 'Width and height must match the selected aspect ratio exactly.' : '');
    const presetSize=(value:string)=>sizeForRatio(value,size,standardSizes,customAllowed,candidate=>!sizeError(candidate,customAllowed,standardSizes));
    const compatiblePresets=presets.filter(p=>presetSize(p.value)!==null);
    const resetPreset=compatiblePresets[0];
    const ratioOptions=[...presets.map(p=>({...p,disabled:presetSize(p.value)===null})),{value:'custom',label:'Custom ratio / manual size'}];
    const [width,height]=size.split('x');
    function changeDimensions(axis:'width'|'height', value:string) {
        setSize(editDimensions(size,axis,value,ratio));setNotice('');setError('');
    }
    function selectRatio(value:string) {
        if(value!=='custom'){
            const nextSize=presetSize(value);
            if(nextSize===null)return;
            setSize(nextSize);
        }
        setRatio(value);
        setNotice('');setError('');
    }
    const providers=Array.from(new Map((data?.credentials??[]).map(k=>[String(k.provider_id),{value:String(k.provider_id),label:k.provider}])).values());
    const saved: ConnectionDisplay = data?.connection ?? {model:data?.model??null, connected:false, checked_at:null, code:data||error?'STATUS_UNAVAILABLE':'STATUS_LOADING', message:error||'Loading the saved image connection.'};
    return <Panel title={title} action={<ConnectionStatus connection={saved}/>}><div className="pm-dc-form">
        <ConnectionNotice connection={saved}/>

        {error&&<p role="alert" className="pm-admin-error">{error}</p>}{notice&&<p role="status" className="pm-admin-notice pm-admin-notice-success">{notice}</p>}
        {!data&&!error&&<p role="status">Loading image connection…</p>}
        {data&&<><small>Configuration: {data.status} · Shared with {sharedWith} · Saved size: {data.size.replace('x',' × ')} px</small><div className="pm-admin-field-grid">
            <AdminChoice id="editorial-image-provider" label="Provider" value={provider} options={providers} disabled={busy} onChange={v=>{setProvider(v);setKey('');setMoveToImage(false);}}/>
            <AdminChoice id="editorial-image-model" label="Image model" value={model} options={data.models.map(option=>({...option,disabled:false}))} disabled={busy} onChange={setModel}/>
            <AdminChoice id="editorial-image-size" label="Image aspect ratio" value={ratio} options={ratioOptions} disabled={busy} onChange={selectRatio}/>
            <AdminChoice id="editorial-image-key" label="API credential" value={key} options={data.credentials.filter(k=>String(k.provider_id)===provider).map(k=>({value:String(k.id),label:`${k.name} · ••••${k.suffix}${k.slot==='editorial_image_api_key'?' · Image only':' · Legacy/shared'}`}))} disabled={busy} onChange={v=>{setKey(v);setMoveToImage(data.credentials.find(k=>String(k.id)===v)?.can_move_to_image===true);}}/>
            <div className="pm-admin-field"><label htmlFor="editorial-image-width">Image width (px)</label><input id="editorial-image-width" type="text" inputMode="numeric" maxLength={4} value={width} disabled={busy} aria-invalid={!!dimensionError} aria-describedby={dimensionError?"editorial-image-size-help":undefined} onChange={e=>{if(/^\d{0,4}$/.test(e.target.value))changeDimensions('width',e.target.value);}}/></div>
            <div className="pm-admin-field"><label htmlFor="editorial-image-height">Image height (px)</label><input id="editorial-image-height" type="text" inputMode="numeric" maxLength={4} value={height} disabled={busy} aria-invalid={!!dimensionError} aria-describedby={dimensionError?"editorial-image-size-help":undefined} onChange={e=>{if(/^\d{0,4}$/.test(e.target.value))changeDimensions('height',e.target.value);}}/></div>
        </div>{selectedKey?.can_move_to_image&&<label className="pm-admin-check-row"><span>Move this key to the dedicated image-only pool after verification (recommended)</span><input type="checkbox" checked={moveToImage} disabled={busy} onChange={e=>setMoveToImage(e.target.checked)}/></label>}{selectedKey&&selectedKey.slot!=='editorial_image_api_key'&&!selectedKey.can_move_to_image&&<small className="pm-admin-hint">This key is also assigned to text features. Its text routes will stay unchanged. For an image-only key, add a new dedicated image credential instead.</small>}{dimensionError&&<small id="editorial-image-size-help" className="pm-admin-error" role="alert">{dimensionError}</small>}{resetPreset&&!!dimensionError&&<div><button type="button" className="pm-admin-button" disabled={busy} onClick={()=>selectRatio(resetPreset.value)}>Reset to available preset</button></div>}{!presets.length&&<small className="pm-admin-hint">No active image presets. Enter dimensions manually or add a preset in Master data.</small>}{!!selectedOption?.missing_prices?.length&&<p role="status" className="pm-admin-error">Set a current price for {selectedOption.missing_prices.join(', ')} in <Link href={applicationUrl("/admin/ai/workspace/models")}>Models &amp; prices</Link> before testing.</p>}{!data.models.length&&<small className="pm-admin-error">No active image models. Add or activate models in Models &amp; prices.</small>}<div className="pm-admin-editor-actions"><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={busy||!!dimensionError||!data.credentials.some(k=>String(k.id)===key)||!data.models.some(m=>m.value===model&&!m.disabled)} onClick={()=>void save()}>{busy?'Testing…':'Test & save connection'}</button><Link className="pm-admin-button" href={applicationUrl("/admin/ai/workspace/keys?slot=editorial_image_api_key")}>Manage API keys</Link><Link className="pm-admin-button" href={applicationUrl("/admin/ai/workspace/models")}>Models &amp; prices</Link><Link className="pm-admin-button" href={applicationUrl("/admin/master-data?category=editorial_image_ratio")}>Manage aspect ratios</Link></div></>}
    </div></Panel>;
}
