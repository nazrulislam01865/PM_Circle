import type { ResumeFields } from './ResumeDraftPreview';
import type { ResumeDocument } from './resumeFieldSchema';
import type { ResumeBuilderTemplate } from './resumeBuilderTemplates';
import { privateResumeSections } from './resumeFieldSchema';

/** Plain-text export follows the current visual template, without markup or hidden sections. */
export function resumePlainText(data: ResumeFields, document: ResumeDocument, template: ResumeBuilderTemplate) {
    const visible = (key: string) => !template.basicFields || template.basicFields.includes(key);
    const identity = (key: keyof ResumeFields) => visible(key) ? data[key] : '';
    const contact = [data.email, identity('location'), ...(['phone','portfolio','github','linkedin'] as const).map(key => visible(key) ? document[key] : '')].filter(Boolean).join(' · ');
    const heading = [identity('name'), visible('headline') ? document.headline || data.role : identity('role'), contact].filter(Boolean).join('\n');
    const output = [heading, identity('summary')];
    for (const id of template.sections) {
        const section=privateResumeSections.find(item=>item.id===id);
        if (!section) continue;
        const hidden=template.hiddenFields[id]??[];
        const rows=(document[id]??[]).map(row=>(section.fields as readonly (readonly [keyof typeof row,string])[]).filter(([key])=>!hidden.includes(key)).map(([key])=>row[key]?.trim()).filter(Boolean).join('\n')).filter(Boolean);
        if (rows.length) output.push(section.title+'\n'+rows.join('\n\n'));
    }
    return output.map(text => text.trim()).filter(Boolean).join('\n\n')+'\n';
}
