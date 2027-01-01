import type { CSSProperties } from 'react';
import type { PrivateResumeSectionId, ResumeDocument, ResumeEntry } from './resumeFieldSchema';

/** Length and spacing of a résumé. The numbers match app/Domain/Identity/Services/ResumeLayout.php, which the PDF and Word files use. */
export type ResumeLayout = { pages: 0 | 1 | 2 | 3; spacing: 'relaxed' | 'normal' | 'compact' | 'tight'; headings: 'large' | 'medium' | 'small'; margins: 'wide' | 'normal' | 'narrow'; order?: string[]; columns?: Record<string, ResumeColumn> };
export type ResumeColumn = 'side' | 'main';
export const defaultResumeLayout: ResumeLayout = { pages: 2, spacing: 'normal', headings: 'medium', margins: 'normal' };

/** Gap multiplier and line height. */
export const spacingSizes = { relaxed: [1, 1.35], normal: [0.7, 1.25], compact: [0.45, 1.18], tight: [0.15, 1.08] } as const;
/** Point sizes: name, section title, entry title. Body text is always 10pt. */
export const headingSizes = { large: [22, 16, 12], medium: [18, 13, 11], small: [16, 12, 10.5] } as const;
/** Side, top and bottom page margins in millimetres. */
export const marginSizes = { wide: [16, 9, 16], normal: [12, 7, 15], narrow: [8, 6, 11] } as const;

// The preview is measured in parts of an A4 page that is 210mm wide.
const mm = (value: number) => `${Math.round(value / 2.1 * 1000) / 1000}cqi`;
const pt = (value: number) => mm(value * 25.4 / 72);
/** Height kept for the date and page number inside the bottom margin. */
export const footerHeight = 7;

export function resumeLayoutProperties(layout: ResumeLayout): CSSProperties {
    const [gap, line] = spacingSizes[layout.spacing];
    const [name, section, entry] = headingSizes[layout.headings];
    const [side, top, bottom] = marginSizes[layout.margins];
    return {
        '--resume-gap': gap, '--resume-line': line,
        '--pm-resume-paper-name': pt(name), '--pm-resume-paper-section': pt(section), '--pm-cv-entry': pt(entry), '--pm-cv-subtitle': pt(entry),
        '--resume-side': mm(side), '--resume-top': mm(top), '--resume-bottom': mm(bottom - footerHeight),
    } as CSSProperties;
}

/** The layouts "Fit" tries, each a little tighter than the one before. It never loosens what the member chose. */
export function fitSteps(layout: ResumeLayout): ResumeLayout[] {
    const steps: ResumeLayout[] = [];
    let current = layout;
    const tighten = <K extends 'spacing' | 'headings' | 'margins'>(key: K, value: ResumeLayout[K], order: readonly string[]) => {
        if (order.indexOf(value) <= order.indexOf(current[key])) return;
        current = { ...current, [key]: value };
        steps.push(current);
    };
    const spacing = Object.keys(spacingSizes), headings = Object.keys(headingSizes), margins = Object.keys(marginSizes);
    tighten('spacing', 'normal', spacing);
    tighten('headings', 'medium', headings);
    tighten('margins', 'normal', margins);
    tighten('spacing', 'compact', spacing);
    tighten('headings', 'small', headings);
    tighten('margins', 'narrow', margins);
    tighten('spacing', 'tight', spacing);
    return steps;
}

const sidebarOrder: PrivateResumeSectionId[] = ['skills', 'languages', 'certifications', 'achievements', 'interests', 'education'];
/** About how many characters fit on a line of each column, and lines on a page. */
const sideWidth = 34, mainWidth = 74, pageLines = 50;

/**
 * Sections for the narrow column of the sidebar layout. Short lists go first, and a section only joins while the
 * column stays shorter than the main one, so neither runs on alone over a mostly empty page.
 * Mirrors ResumeLayout::sidebarSections(), which the PDF and Word files use.
 */
export function sidebarSections(summary: string, document: ResumeDocument, sections: readonly PrivateResumeSectionId[]): Set<string> {
    const lines = (text: string | null | undefined, width: number) => (text ?? '').split(/\r?\n/).reduce((total, line) => total + Math.ceil([...line.trim()].length / width), 0);
    const size = (section: PrivateResumeSectionId, width: number) => {
        const total = (document[section] ?? []).reduce((sum, row) => sum + Object.values(row).reduce((rows: number, value) => rows + lines(value, width), 0), 0);
        return total ? total + 2 : 0;
    };
    let side = 8;
    let main = lines(summary, mainWidth) + 2 + sections.reduce((total, section) => total + size(section, mainWidth), 0);
    const chosen = new Set<string>();
    for (const section of sidebarOrder) {
        const narrow = sections.includes(section) ? size(section, sideWidth) : 0;
        if (!narrow) continue;
        const rest = main - size(section, mainWidth);
        if (section !== 'skills' && side + narrow > Math.max(rest, pageLines)) continue;
        chosen.add(section);
        side += narrow;
        main = rest;
    }
    return chosen;
}

/**
 * The order of the résumé's parts and which of them sit in the side column, after the member's own choices.
 * A part they never moved stays beside its usual neighbour. Mirrors ResumeLayout::arrange().
 */
export function arrangeResume(layout: ResumeLayout, summary: string, document: ResumeDocument, sections: readonly PrivateResumeSectionId[], twoColumns: boolean) {
    const base: string[] = ['summary', ...sections];
    const order = (layout.order ?? []).filter(id => base.includes(id));
    base.forEach((id, index) => {
        if (order.includes(id)) return;
        order.splice(index ? order.indexOf(base[index - 1]) + 1 : 0, 0, id);
    });
    const side = twoColumns ? sidebarSections(summary, document, sections) : new Set<string>();
    if (twoColumns) for (const [id, column] of Object.entries(layout.columns ?? {})) { if (column === 'side') side.add(id); else side.delete(id); }
    return { order, side };
}

/** Moves a part next to another one, or to the end when there is no other. */
export function moveResumePart(order: readonly string[], id: string, target: string | null, after: boolean): string[] {
    const next = order.filter(item => item !== id);
    const at = target === null ? -1 : next.indexOf(target);
    next.splice(at < 0 ? next.length : at + (after ? 1 : 0), 0, id);
    return next;
}

/** Whether a section's entries are short enough to sit two across. Mirrors ResumeLayout::pairsEntries(). */
export function pairsEntries(section: string, rows: readonly ResumeEntry[]): boolean {
    if (section === 'references' || section === 'certifications') return true;
    if (!['competitions', 'leadership'].includes(section) || rows.length < 2) return false;
    return rows.every(row => !row.description?.trim() && [...`${row.title ?? ''}${row.period ?? ''}`].length <= 56);
}
