/** Preserve free-text dates imported from existing CVs; no invented dates. */
export function splitEmploymentPeriod(value: string): [string, string] {
    const separator = " – ";
    const index = value.indexOf(separator);
    if (index >= 0) return [value.slice(0, index), value.slice(index + separator.length)];
    const match = value.match(/^(.*?)\s*(?:–|—|\s+-\s+|\s+to\s+)(.*)$/i);
    return match ? [match[1].trim(), match[2].trim()] : [value, ''];
}
export function joinEmploymentPeriod(from: string, to: string): string {
    return to ? `${from} – ${to}` : from;
}

const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
/** Convert known month formats for the picker; never guess a month for a year-only date. */
export function resumeMonthValue(value: string): string {
    const trimmed = value.trim();
    const iso = trimmed.match(/^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/);
    if (iso) return `${iso[1]}-${iso[2]}`;
    const named = trimmed.match(/^([a-z]+)\.?\s+(\d{4})$/i);
    if (!named) return '';
    const name = named[1].toLowerCase();
    const month = monthNames.findIndex(v=>v.toLowerCase()===name||v.slice(0,3).toLowerCase()===name||(name==='sept'&&v==='September'));
    return month<0?'':`${named[2]}-${String(month+1).padStart(2,'0')}`;
}
export function isCurrentResumePeriod(value: string): boolean {
    return /^(present|current|currently|ongoing|now|to date)$/i.test(value.trim());
}
