export const sourceLabel = (source: string) => source === 'subscription' ? 'Paid' : source === 'complimentary' ? 'Complimentary' : 'Default';
export const dateLabel = (value: string | null) => value ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dhaka' }).format(new Date(value.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00') + (/Z$|[+-]\d\d:?\d\d$|[+-]\d\d$/.test(value) ? '' : 'Z'))) : '—';
export const paymentStatus = (status: string) => ({ pending: 'Pending', initiation_unknown: 'Initiation review', paid: 'Paid', refunded: 'Refunded', reversal_review: 'Reversal review', fulfillment_review: 'Fulfillment review' } as Record<string,string>)[status] ?? status;


const parseUtc = (value: string) => new Date(value.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00') + (/Z$|[+-]\d\d:?\d\d$|[+-]\d\d$/.test(value) ? '' : 'Z'));
// Match Carbon addMonthsNoOverflow for the estimated date; server remains authoritative.
export function previewTerm(mode: string, months: number, starts: string | null, ends: string | null, now = new Date()) {
    if (mode === 'revoke' || !Number.isInteger(months) || months < 1 || months > 60) return null;
    const oldStart = starts ? parseUtc(starts) : null;
    const oldEnd = ends ? parseUtc(ends) : null;
    const active = !!oldStart && !!oldEnd && oldStart <= now && oldEnd > now;
    const start = mode === 'keep' ? oldStart : mode === 'extend' && active ? oldStart : now;
    const base = mode === 'extend' && active ? oldEnd : start;
    if (!start || !base || Number.isNaN(start.getTime()) || Number.isNaN(base.getTime())) return null;
    const end = new Date(base.getTime());
    const day = end.getUTCDate();
    end.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + months);
    const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
    end.setUTCDate(Math.min(day, lastDay));
    return {start:start.toISOString(),end:end.toISOString()};
}
