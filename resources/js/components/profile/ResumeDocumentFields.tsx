import { PMDropdown } from '@/components/pm/PMDropdown';
import { employmentTypes } from './profileResumeFields';
import { ResumePeriodField } from './ResumePeriodField';
import { ResumeRewriteActions } from './ResumeRewriteActions';
import { FormField } from '@/components/pm/FormField';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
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
    // Adding or removing an entry moves focus with it, so keyboard users are not sent back to the top of the page.
    const list = useRef<HTMLDivElement>(null);
    const focusEntry = useRef<number|null>(null);
    useEffect(()=>{
        if (focusEntry.current===null) return;
        const entry = list.current?.querySelectorAll('.pm-resume-entry-editor')[focusEntry.current];
        const target = entry?.querySelector<HTMLElement>('input,textarea,[role="combobox"]') ?? list.current?.querySelector<HTMLElement>('.pm-resume-add');
        focusEntry.current = null;
        target?.focus();
    },[rows.length]);
    // Filled entries fold to one line, so a long résumé stays easy to scan. An entry with an error always opens.
    const [open,setOpen] = useState<number[]>(()=>rows.length===1?[0]:[]);
    const isOpen = (index:number)=>open.includes(index)||!rows[index]?.title?.trim()&&!rows[index]?.subtitle?.trim()||Object.keys(errors).some(key=>errors[key]&&key.startsWith(`document.${section.id}.${index}.`));
    const toggle = (index:number)=>setOpen(isOpen(index)?open.filter(i=>i!==index):[...open,index]);
    const remove = (index:number)=>{ setOpen(old=>old.filter(i=>i!==index).map(i=>i>index?i-1:i)); focusEntry.current = Math.min(index,rows.length-2); if (focusEntry.current<0) focusEntry.current = 0; onChange(rows.filter((_,i)=>i!==index)); };
    const add = ()=>{ setOpen(old=>[...old,rows.length]); focusEntry.current = rows.length; onChange([...rows,{}]); };
    const experienceOrder = ['subtitle','title','employment_type','location','period','description','technical','soft'];
    const fields = (section.id === 'experience' ? [...section.fields].sort((a,b)=>experienceOrder.indexOf(a[0])-experienceOrder.indexOf(b[0])) : section.fields).filter(([key])=>!hiddenFields.includes(key));
    return <div ref={list} className="pm-resume-entry-list">
        {rows.map((row,index)=><div key={index} className={`pm-resume-entry-editor${isOpen(index)?'':' is-folded'}`}>
            <div className="pm-resume-builder-row"><button type="button" className="pm-resume-entry-toggle" aria-expanded={isOpen(index)} aria-label={`${section.title} ${index+1}: ${row.title||'New entry'}`} onClick={()=>toggle(index)}><ChevronDown aria-hidden="true"/><span><strong>{row.title?.trim()||`${section.title} ${index+1}`}</strong>{(row.subtitle||row.period)&&<small>{[row.subtitle,row.period].filter(Boolean).join(' · ')}</small>}</span></button><ResumeIconButton className="pm-resume-remove-entry" disabled={disabled} onClick={()=>remove(index)} label={`Remove ${section.title} entry ${index+1}`}><Trash2 aria-hidden="true"/></ResumeIconButton></div>
            {isOpen(index)&&<div className="pm-resume-field-grid">{fields.map(([key,label])=>{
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
                return <div className={multiline||datePeriod||(section.id==='education'&&key==='subtitle')?'pm-resume-field-wide':undefined} key={key}>
                    <FormField label={label} htmlFor={id} error={error} labelActions={aiActions}>
                        {multiline?(suggestion?<div id={id} role="group" aria-label={label}>{suggestion}</div>:<textarea id={id} className="pm-textarea" rows={4} maxLength={4000} disabled={disabled} value={value} aria-invalid={!!error} onChange={e=>update(e.target.value)}/>)
                        :key==='employment_type'?<PMDropdown id={id} value={value} onValueChange={update} options={choices.map(v=>({value:v,label:v}))} placeholder="Select employment type" disabled={disabled} invalid={!!error}/>
                        :datePeriod?<ResumePeriodField id={id} value={value} onChange={update} disabled={disabled} education={section.id==='education'} error={error}/>
                        :<input id={id} className="pm-input" maxLength={255} disabled={disabled} value={value} aria-invalid={!!error} onChange={e=>update(e.target.value)}/>}
                    </FormField>
                </div>;
            })}</div>}
        </div>)}
        <button type="button" className="pm-button pm-button-outline pm-resume-add" disabled={disabled||rows.length>=20} onClick={add}><Plus aria-hidden="true"/> {section.id==='experience'?'Add experience':`Add ${section.title.toLowerCase()} entry`}</button>
    </div>;
}
