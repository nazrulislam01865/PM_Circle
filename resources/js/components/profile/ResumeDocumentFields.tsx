import { PMDropdown } from '@/components/pm/PMDropdown';
import { employmentTypes } from './profileResumeFields';
import { ResumePeriodField } from './ResumePeriodField';
import { ResumeRewriteActions } from './ResumeRewriteActions';
import { FormField } from '@/components/pm/FormField';
import type { ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ResumeIconButton } from './ResumeIconButton';

import { privateResumeSections, resumeRewriteLabel, type ResumeLongField, type ResumeEntry, type ResumeDocument, type ResumeSectionId } from './resumeFieldSchema';
export { resumeSections, contactFields, resumeBasicFields, resumeIdentityFields, resumeSectionNavigation, type ResumeSectionId, type ResumeEntry, type ResumeDocument, type ResumeContactKey } from './resumeFieldSchema';
export function emptyDocument(): ResumeDocument {
    return {headline:'',phone:'',portfolio:'',github:'',linkedin:'',education:[],experience:[],research:[],projects:[],skills:[],achievements:[],interests:[],languages:[],certifications:[]};
}
export function sampleDocument(): ResumeDocument {
    return {...emptyDocument(), headline:'Project Coordinator', education:[{title:'Example University',subtitle:'Bachelor of Business Administration',period:'2018 – 2022'}],experience:[{title:'Meghna Digital Services',subtitle:'Project Coordinator',location:'Dhaka, Bangladesh',period:'2023 – Present',description:'Maintain delivery schedules and issue logs.\nPrepare weekly status updates.'}],skills:[{title:'Professional skills',description:'Project coordination, reporting'}]};
}
export function ResumeRepeatableSection({ section, hiddenFields = [], rows, onChange, errors, disabled, onSuggest, renderSuggestion, suggestionsDisabled = false }: {
    section: typeof privateResumeSections[number]; hiddenFields?: (keyof ResumeEntry)[]; rows: ResumeEntry[];
    onChange: (rows: ResumeEntry[]) => void; errors: Record<string,string>; disabled: boolean; suggestionsDisabled?: boolean;
    onSuggest?: (index: number, field: ResumeLongField, label: string, text: string, tailor?: boolean) => void;
    renderSuggestion?: (index: number, field: ResumeLongField) => ReactNode;
}) {
    const experienceOrder = ['subtitle','title','employment_type','period','location','description','technical','soft'];
    const fields = (section.id === 'experience' ? [...section.fields].sort((a,b)=>experienceOrder.indexOf(a[0])-experienceOrder.indexOf(b[0])) : section.fields).filter(([key])=>!hiddenFields.includes(key));
    return <>
        {rows.map((row,index)=><div key={index} className="pm-resume-entry-editor">
            <div className="pm-resume-builder-row"><strong>{section.id==='experience'?'Job':section.title} {index+1}</strong><ResumeIconButton className="pm-resume-remove-entry" disabled={disabled} onClick={()=>onChange(rows.filter((_,i)=>i!==index))} label={`Remove ${section.title} entry ${index+1}`}><Trash2 aria-hidden="true"/></ResumeIconButton></div>
            <div className="pm-resume-field-grid">{fields.map(([key,label])=>{
                const id=`resume-${section.id}-${index}-${key}`;
                const error=errors[`document.${section.id}.${index}.${key}`];
                const multiline=key==='description'||key==='courses';
                const rewriteLabel=multiline?resumeRewriteLabel(section.id as ResumeSectionId,key as ResumeLongField):undefined;
                const value=row[key]??'';
                const update=(next:string)=>onChange(rows.map((item,i)=>i===index?{...item,[key]:next}:item));
                const aiActions=multiline&&rewriteLabel&&onSuggest?<ResumeRewriteActions label={`${label}, ${section.title} entry ${index+1}`} disabled={disabled||suggestionsDisabled||value.trim().length<2} onRewrite={()=>onSuggest(index,key as ResumeLongField,rewriteLabel,value)} onTailor={section.id==='experience'&&key==='description'?()=>onSuggest(index,key as ResumeLongField,rewriteLabel,value,true):undefined}/>:undefined;
                const datePeriod=key==='period'&&(section.id==='experience'||section.id==='education');
                const suggestion=multiline?renderSuggestion?.(index,key as ResumeLongField):null;
                const choices=key==='employment_type'?[...new Set([...employmentTypes,...(value?[value]:[])])]:[];
                return <div className={multiline||datePeriod||(section.id==='experience'&&key==='location')?'pm-resume-field-wide':undefined} key={key}>
                    <FormField label={label} htmlFor={id} error={error} labelActions={aiActions}>
                        {multiline?(suggestion?<div id={id} role="group" aria-label={label}>{suggestion}</div>:<textarea id={id} className="pm-textarea" rows={4} maxLength={4000} disabled={disabled} value={value} aria-invalid={!!error} onChange={e=>update(e.target.value)}/>)
                        :key==='employment_type'?<PMDropdown id={id} value={value} onValueChange={update} options={choices.map(v=>({value:v,label:v}))} placeholder="Select employment type" disabled={disabled} invalid={!!error}/>
                        :datePeriod?<ResumePeriodField id={id} value={value} onChange={update} disabled={disabled} education={section.id==='education'} error={error}/>
                        :<input id={id} className="pm-input" maxLength={255} disabled={disabled} value={value} aria-invalid={!!error} onChange={e=>update(e.target.value)}/>}
                    </FormField>
                </div>;
            })}</div>
        </div>)}
        <button type="button" className="pm-button pm-button-outline pm-resume-add" disabled={disabled||rows.length>=20} onClick={()=>onChange([...rows,{}])}><Plus aria-hidden="true"/> {section.id==='experience'?'Add another experience':`Add ${section.title.toLowerCase()} entry`}</button>
    </>;
}
