import { useState } from 'react';
import { Plus } from 'lucide-react';
import { AdminCreatableMultiChoice } from '@/components/admin/AdminCreatableMultiChoice';
import { CheckField } from '@/components/admin/ai/SettingsShared';

const domains = (value: string) => [...new Set((value ?? '').split(/[,\s]+/).filter(Boolean).map(domain=>domain.toLowerCase()))];

/** Use the existing allow/exclude policy, not a parallel source registry. */
export function SourceDomainChecklist({allowed,excluded,onChange,error}: {allowed:string;excluded:string;onChange:(allowed:string,excluded:string)=>void;error?:string}) {
    const [adding,setAdding]=useState(false);
    const enabled=domains(allowed), disabled=domains(excluded);
    const suggested = [{value:'bdjobs.com',label:'BDjobs (Bangladesh Job Portal)'},{value:'digestpress.com',label:'DigestPress (PM & development news)'},{value:'ilo.org',label:'ILO'},{value:'unjobs.org',label:'UN Jobs'},{value:'pmi.org',label:'Project Management Institute'}];
    const configured=[...new Set([...suggested.map(source=>source.value),...enabled,...disabled])];
    function toggle(domain:string, checked:boolean) {
        const nextAllowed=enabled.filter(value=>value!==domain), nextExcluded=disabled.filter(value=>value!==domain);
        if(checked) nextAllowed.push(domain); else nextExcluded.push(domain);
        onChange(nextAllowed.join(', '),nextExcluded.join(', '));
    }
    return <div className="pm-dc-stack">
        <h3>Data sources checklist</h3>
        {configured.length===0&&<p className="pm-admin-hint">No publisher restrictions configured.</p>}
        <div className="pm-insight-source-list">{configured.map(domain=><div key={domain} className="pm-insight-source-row"><CheckField checked={enabled.includes(domain)&&!disabled.includes(domain)} onChange={checked=>toggle(domain,checked)}>{suggested.find(source=>source.value===domain)?.label??domain}<small>{domain}</small></CheckField><span className="pm-admin-hint">{disabled.includes(domain)?'Excluded':enabled.includes(domain)?'Allowed':'Not configured'}</span></div>)}</div>
        <p className="pm-admin-hint">LinkedIn Jobs API — not connected (requires authorized publisher access).</p>
        <div className="pm-dc-actions pm-dc-actions-end"><button type="button" className="pm-admin-button" aria-expanded={adding} disabled={!adding&&enabled.length>=16} onClick={()=>setAdding(value=>!value)}><Plus size={16}/>{adding?'Close source entry':'Add New Source'}</button></div>
        {(adding||error)&&<AdminCreatableMultiChoice id="career-trends-preferred-domains" label="Add publisher domain" options={suggested.filter(option=>!enabled.includes(option.value))} value={[]} onChange={value=>{if(value.length&&enabled.length<16){const domain=value[0].trim().toLowerCase();toggle(domain,true);setAdding(false);}}} maxSelections={16} error={error}/>}
        <p className="pm-admin-hint">Uncheck to exclude a publisher. Removing the last allowed domain permits other eligible publishers, except explicitly excluded domains.</p>
    </div>;
}
