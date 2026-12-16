import type { PrivateResumeSectionId, ResumeDocument, ResumeEntry } from './resumeFieldSchema';

export type ResumeBuilderTemplate = {id:string;name:string;category:string;description:string;style:'classic'|'modern'|'minimal'|'amber-sidebar'|'native-word';basicFields?:string[];sections:PrivateResumeSectionId[];hiddenFields:Partial<Record<PrivateResumeSectionId,(keyof ResumeEntry)[]>>};
export function visibleResumeDocument(document: ResumeDocument, template: ResumeBuilderTemplate): ResumeDocument {
    const result={...document};
    for(const key of Object.keys(document) as (keyof ResumeDocument)[]) {
        const rows=document[key];
        if(!Array.isArray(rows))continue;
        const section=key as PrivateResumeSectionId;
        result[section]=template.sections.includes(section)?rows.map(row=>Object.fromEntries(Object.entries(row).filter(([field])=>!template.hiddenFields[section]?.includes(field as keyof ResumeEntry)))):[];
    }
    return result;
}
