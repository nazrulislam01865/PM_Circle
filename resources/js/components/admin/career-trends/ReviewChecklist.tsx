import { CheckField } from '@/components/admin/ai/SettingsShared';
const items = [
    ['sources','Source links and dates verified'],
    ['headline','Headline fact-checked against the evidence'],
    ['takeaway','Key takeaway checked if present'],
    ['disclosure','AI Generated disclosure confirmed'],
] as const;
export function ReviewChecklist({checked,onChange,disabled}: {checked:string[];onChange:(values:string[])=>void;disabled:boolean}) {
    return <fieldset className="pm-admin-panel pm-dc-stack"><legend>Editorial checklist</legend><p className="pm-admin-hint">Confirm each item after reviewing the saved draft and its citations. AI self-assessment does not verify facts.</p>{items.map(([key,label])=><CheckField key={key} checked={checked.includes(key)} onChange={disabled?undefined:value=>onChange(value?[...checked,key]:checked.filter(item=>item!==key))}>{label}</CheckField>)}</fieldset>;
}
