import type { PrivateResumeSectionId, ResumeDocument, ResumeEntry } from './resumeFieldSchema';
import type { ResumeBuilderTemplate } from './resumeBuilderTemplates';

export type BuilderSection = 'basic' | 'summary' | PrivateResumeSectionId;
export const resumeBuilderGroups = [
    { id: 'personal', label: 'Personal Information', sections: ['basic', 'summary'] },
    { id: 'experience', label: 'Experience & Projects', sections: ['experience', 'projects', 'leadership'] },
    { id: 'education', label: 'Education & Credentials', sections: ['education', 'certifications', 'achievements'] },
    { id: 'skills', label: 'Skills & Research', sections: ['skills', 'languages', 'research', 'publications', 'competitions'] },
    { id: 'additional', label: 'Additional Information', sections: ['interests', 'references', 'additional'] },
] as const satisfies readonly { id: string; label: string; sections: readonly BuilderSection[] }[];
export type BuilderGroupId = typeof resumeBuilderGroups[number]['id'];
export function groupForSection(section: BuilderSection): BuilderGroupId {
    return resumeBuilderGroups.find(group => (group.sections as readonly BuilderSection[]).includes(section))?.id ?? 'personal';
}

/** Live content readiness, distinct from the explicit Save & Continue review state.
 * Empty optional groups count only after review; hidden template fields do not count.
 * The server remains authoritative for validating a save.
 */
export function resumeCompleteGroups(
    fields: { name: string; email: string },
    document: ResumeDocument,
    template: ResumeBuilderTemplate,
    reviewed: readonly BuilderGroupId[],
): BuilderGroupId[] {
    const filled = (value: unknown): boolean => typeof value === 'string' && value.trim() !== '';
    return resumeBuilderGroups.filter(group => {
        if (group.id === 'personal') {
            return filled(fields.name) && /^[^\s@]+@[^\s@]+$/.test(fields.email.trim());
        }
        let populated = false;
        for (const section of group.sections) {
            if (!template.sections.includes(section)) continue;
            const hidden = template.hiddenFields[section] ?? [];
            for (const row of document[section] ?? []) {
                if (!Object.entries(row).some(([key, value]) => !hidden.includes(key as keyof ResumeEntry) && filled(value))) continue;
                populated = true;
                const required: (keyof ResumeEntry)[] = section === 'experience' || section === 'education' ? ['title', 'subtitle'] : ['title'];
                if (required.some(key => !hidden.includes(key) && !filled(row[key]))) return false;
            }
        }
        return populated || reviewed.includes(group.id);
    }).map(group => group.id);
}
