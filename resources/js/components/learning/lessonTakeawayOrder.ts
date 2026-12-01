import type { TakeawayKey } from '@/types/learning';

export const takeawayLabels: Record<TakeawayKey, string> = {takeaway:'Definition',example:'Example',application:'Practical implication'};
export function orderedTakeaways(order?: TakeawayKey[]): TakeawayKey[] {
    const defaults: TakeawayKey[] = ['takeaway','example','application'];
    return [...new Set([...(order ?? []).filter(key=>defaults.includes(key)),...defaults])];
}
