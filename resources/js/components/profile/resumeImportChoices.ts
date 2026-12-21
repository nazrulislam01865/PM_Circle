import type { ResumeFields } from './ResumeDraftPreview';
import type { ResumeDocument, ResumeEntry, PrivateResumeSectionId } from './resumeFieldSchema';

type FieldKey = Exclude<keyof ResumeFields,'email'>;
type ContactKey = 'headline'|'phone'|'portfolio'|'github'|'linkedin';
type Selection = {fields:Partial<ResumeFields>; document:Partial<ResumeDocument>};
type Decision = 'available'|'conflict'|'duplicate'|'ambiguous'|'full';
type Candidate = {key:string; label:string; text:string; previous:string; state:Decision} & (
    {kind:'basic'; field:FieldKey; value:string} | {kind:'contact'; field:ContactKey; value:string} |
    {kind:'entry'; field:PrivateResumeSectionId; value:ResumeEntry; match:number}
);
const basic: Record<FieldKey,string>={name:'Name',role:'Role',company:'Company',location:'Location',summary:'Summary',period:'Employment period',responsibilities:'Responsibilities',skills:'Skills',degree:'Degree',institution:'Institution',certification:'Certification'};
const contacts: Record<ContactKey,string>={headline:'Headline',phone:'Phone',portfolio:'Portfolio',github:'GitHub',linkedin:'LinkedIn'};
const sections: Record<PrivateResumeSectionId,string>={education:'Education',experience:'Experience',research:'Research',projects:'Projects',skills:'Skills',achievements:'Achievements',interests:'Interests',languages:'Languages',certifications:'Certifications',publications:'Publications',competitions:'Competitions',leadership:'Leadership',references:'References',additional:'Additional information'};
const caption=(v:string) => v.trim().replace(/\s+/g,' ').toLowerCase();
const nonempty=(v:unknown):v is string => typeof v==='string' && v.trim()!=='';
const permittedEntryKeys = ['title','location','subtitle','period','description','courses','technical','soft','team','employment_type'] as const;
const cleaned=(entry:ResumeEntry):ResumeEntry=>Object.fromEntries(permittedEntryKeys.filter(k=>nonempty(entry[k])).map(k=>[k,entry[k]!.trim()]));
const readEntry=(entry:ResumeEntry)=>permittedEntryKeys.map(k=>entry[k]).filter(nonempty).join(' · ');
function identity(entry:ResumeEntry) {
    const title=caption(entry.title||''), sub=caption(entry.subtitle||''), date=caption(entry.period||'');
    return title ? JSON.stringify([title,sub,date]) : '';
}
const stateFor=(before:string, incoming:string):Decision=>caption(before)===caption(incoming)?'duplicate':before.trim()?'conflict':'available';

/** Only non-empty, explicitly allowed document fields can be selected. Verified account email is never imported. */
export function resumeImportChoices(input:Selection, current:ResumeFields, doc:ResumeDocument):Candidate[] {
    const choices:Candidate[]=[];
    for (const key of Object.keys(basic) as FieldKey[]) {
        const value=input.fields[key]; if(!nonempty(value)) continue;
        const previous=current[key]||'';
        choices.push({kind:'basic',key:'basic:'+key,field:key,label:basic[key],text:value,previous,value,state:stateFor(previous,value)});
    }
    for (const key of Object.keys(contacts) as ContactKey[]) {
        const value=input.document[key]; if(!nonempty(value)) continue;
        const previous=doc[key]||'';
        choices.push({kind:'contact',key:'contact:'+key,field:key,label:contacts[key],text:value,previous,value,state:stateFor(previous,value)});
    }
    for (const field of Object.keys(sections) as PrivateResumeSectionId[]) {
        const seen=new Set<string>(); const existing=doc[field]||[];
        for(const [index,item] of (input.document[field] || []).entries()) {
            if(!item||typeof item!=='object') continue;
            const value=cleaned(item), text=readEntry(value); if(!text) continue;
            const sig=identity(value), duplicateKey=sig||caption(text), identical=existing.findIndex(x=>caption(readEntry(x))===caption(text));
            const matches=sig?existing.map((x,i)=>identity(x)===sig?i:-1).filter(i=>i>=0):[];
            // Multiple possible matches stay skipped. Never guess which private record to replace.
            const match=identical>=0?identical:matches.length===1?matches[0]:-1;
            const previous=match>=0?readEntry(existing[match]):'';
            const state=seen.has(duplicateKey)||identical>=0?'duplicate':match>=0?'conflict':existing.length>=20?'full':matches.length>1?'ambiguous':'available';
            seen.add(duplicateKey);
            choices.push({kind:'entry',key:`entry:${field}:${index}`,field,value,match,label:sections[field],text,previous,state});
        }
    }
    return choices;
}
/** Non-mutating. Never truncate a record set or silently exceed the server's 20-entry limit. */
export function applyResumeImportChoices(fields:ResumeFields, doc:ResumeDocument, choices:Candidate[], selected:ReadonlySet<string>) {
    const nextFields={...fields}, nextDoc={...doc};
    for (const c of choices){
        if(!selected.has(c.key)||c.state==='duplicate'||c.state==='ambiguous'||c.state==='full') continue;
        if(c.kind==='basic') nextFields[c.field]=c.value;
        else if(c.kind==='contact') nextDoc[c.field]=c.value;
        else {
            const rows=[...(nextDoc[c.field]??[])];
            if(c.match>=0) rows[c.match]={...rows[c.match],...c.value};
            else if(rows.length>=20) throw new Error(`Choose fewer ${sections[c.field]} entries, or remove an existing entry. Up to 20 are supported.`);
            else rows.push({...c.value});
            nextDoc[c.field]=rows;
        }
    }
    return {fields:nextFields,document:nextDoc};
}
