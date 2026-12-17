import type { CSSProperties } from 'react';
import type { PrivateResumeSectionId, ResumeDocument, ResumeEntry } from './resumeFieldSchema';

export type ResumeBuilderTemplate = {id:string;name:string;category:string;description:string;style:'classic'|'modern'|'minimal'|'amber-sidebar'|'native-word';design?:{font?:'sans'|'serif';accent?:string;sidebar?:string};basicFields?:string[];sections:PrivateResumeSectionId[];hiddenFields:Partial<Record<PrivateResumeSectionId,(keyof ResumeEntry)[]>>};
const resumeFonts = {
    sans: 'Arial, sans-serif',
    serif: 'Georgia, serif',
};

export function resumeDesignProperties(template?: ResumeBuilderTemplate): CSSProperties {
    const design = template?.design;
    return {
        '--resume-font': design?.font ? resumeFonts[design.font] : undefined,
        '--resume-accent': design?.accent,
        '--resume-sidebar': design?.sidebar,
    } as CSSProperties;
}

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
