import type { TakeawayKey, TakeawayRow, TakeawayType } from '@/types/learning';

export const takeawayLabels: Record<TakeawayKey, string> = {takeaway:'Definition',example:'Example',application:'Practical implication'};
export function orderedTakeaways(order?: TakeawayKey[]): TakeawayKey[] {
    const defaults: TakeawayKey[] = ['takeaway','example','application'];
    return [...new Set([...(order ?? []).filter(key=>defaults.includes(key)),...defaults])];
}

// Historical display labels only; authoring choices come from Master Data.
const legacyTakeawayLabels: Record<string, string> = {
    idea: 'Idea', definition: 'Definition', example: 'Example', practical_implication: 'Practical implementation', when_to_apply: 'When to apply',
};

export function takeawayLabel(type: string, labels: Record<string, string> = {}): string {
    return (Object.hasOwn(labels, type) ? labels[type] : undefined) ?? (Object.hasOwn(legacyTakeawayLabels, type) ? legacyTakeawayLabels[type] : undefined) ?? type.replace(/_/g, ' ');
}

/** The new rows are authoritative, even when empty. Older saved lessons remain readable. */
export function lessonTakeawayRows(lesson: { takeaway_rows?: TakeawayRow[]; takeaway_order?: TakeawayKey[]; takeaway?: string | null; example?: string | null; application?: string | null; when_to_apply?: string | null }): TakeawayRow[] {
    if (Array.isArray(lesson.takeaway_rows)) return lesson.takeaway_rows;
    const types: Record<TakeawayKey, TakeawayType> = { takeaway: 'definition', example: 'example', application: 'practical_implication' };
    const rows: TakeawayRow[] = orderedTakeaways(lesson.takeaway_order).flatMap(key => {
        const text = lesson[key];
        return text?.trim() ? [{type: types[key], topic: '', remember: text}] : [];
    });
    if (lesson.when_to_apply?.trim()) rows.push({type:'when_to_apply', topic:'', remember:lesson.when_to_apply});
    return rows;
}
