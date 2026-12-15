import type { ResumeDocument, ResumeEntry, ResumeLongField, ResumeSectionId } from './resumeFieldSchema';

type Target = { kind: 'summary' } | { kind: 'entry'; section: ResumeSectionId; index: number; field: ResumeLongField };
const sections: ResumeSectionId[] = ['education', 'experience', 'research', 'projects', 'skills', 'achievements', 'interests', 'languages', 'certifications'];
const fields: [keyof ResumeEntry, string][] = [
    ['title', 'Title'], ['subtitle', 'Role / qualification'], ['period', 'Period'], ['employment_type', 'Employment type'],
    ['description', 'Details'], ['courses', 'Courses'], ['technical', 'Technical skills'], ['soft', 'Soft skills'],
];
const clip = (value: string, limit: number) => Array.from(value).slice(0, Math.max(0, limit)).join('');
const length = (value: string) => Array.from(value).length;

/** Bounded CV-wide evidence. Keep entries labelled and never include dedicated contact or team fields. */
export function resumeSuggestionContext(target: Target, role: string, document: ResumeDocument, summary = '', limit = 4998): string {
    if (target.kind === 'entry' && !document[target.section]?.[target.index]) return '';
    const groups: string[] = [];
    const line = (label: string, value: string | null | undefined) => value?.trim() ? `${label}: ${clip(value.trim(), 480)}` : '';
    const identity = [line('Current role', role), line('Professional headline', document.headline),
        target.kind !== 'summary' ? line('Professional summary', summary) : ''].filter(Boolean).join('\n');
    if (identity) groups.push(identity);
    for (const section of sections) {
        const rows = (document[section] ?? []).map((row, index) => {
            const selected = target.kind === 'entry' && section === target.section && index === target.index;
            const details = fields.filter(([key]) => !selected || key !== target.field)
                .map(([key, label]) => line(label, row[key])).filter(Boolean).join(' | ');
            return details ? `${section} entry ${index + 1}${selected ? ' (selected entry)' : ''}: ${details}` : '';
        }).filter(Boolean);
        if (rows.length) groups.push(rows.join('\n'));
    }
    // Share the character budget across populated sections rather than letting a long first section consume it.
    let remaining = Math.max(0, Math.min(4998, Math.floor(limit))) - Math.max(0, groups.length - 1);
    const excerpts: string[] = [];
    // Reserve space for shorter groups first, then fairly divide the rest; restore the original order.
    const ordered = groups.map((value, index) => ({value, index})).sort((a,b) => length(a.value) - length(b.value));
    for (let i = 0; i < ordered.length; i++) {
        const {value, index} = ordered[i];
        const allowance = Math.max(0, Math.floor(remaining / (ordered.length - i)));
        excerpts[index] = clip(value, allowance);
        remaining -= length(excerpts[index]);
    }
    return excerpts.filter(Boolean).join('\n');
}
