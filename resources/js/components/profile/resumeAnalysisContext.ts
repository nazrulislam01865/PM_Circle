import { privateResumeSections, type ResumeDocument } from './resumeFieldSchema';

/** Format the editable CV as labelled text rather than a truncated JSON string.
 * Exclude direct contact fields, references and project team names from draft reviews. */
export function resumeAnalysisContext(identity: {role: string; company: string; summary: string}, document: ResumeDocument, limit = 18000): string {
    const length = (value: string) => Array.from(value).length;
    const clip = (value: string, max: number) => Array.from(value).slice(0, Math.max(0, max)).join('');
    const line = (label: string, value?: string | null) => value?.trim() ? `${label}: ${value.trim()}` : '';
    const groups = [[line('Current role', identity.role), line('Professional headline', document.headline), line('Current company', identity.company), line('Professional summary', identity.summary)].filter(Boolean).join('\n')];
    for (const section of privateResumeSections) {
        if (section.id === 'references') continue;
        const entries = (document[section.id] ?? []).map(row => section.fields.filter(([key]) => key !== 'team' && key !== 'location').map(([key,label]) => line(label, row[key])).filter(Boolean).join('\n')).filter(Boolean);
        if (entries.length) groups.push(`${section.title}\n${entries.join('\n\n')}`);
    }
    const nonempty = groups.filter(Boolean);
    const budget = Math.max(0, Math.min(18000, Math.floor(limit)));
    if (length(nonempty.join('\n\n')) <= budget) return nonempty.join('\n\n');
    let remaining = Math.max(0, budget - 2 * (nonempty.length - 1));
    const result: string[] = [];
    const ordered = nonempty.map((value,index)=>({value,index})).sort((a,b)=>length(a.value)-length(b.value));
    for (let i=0; i<ordered.length; i++) {
        const {value,index} = ordered[i];
        result[index] = clip(value, Math.floor(remaining/(ordered.length-i)));
        remaining -= length(result[index]);
    }
    return clip(result.filter(Boolean).join('\n\n'), budget);
}
