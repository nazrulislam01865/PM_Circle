export type ResumeContactType = 'phone' | 'email' | 'portfolio' | 'github' | 'linkedin';

export function cleanResumeContactValue(type: ResumeContactType, value: string | null | undefined): string {
    const source = String(value ?? '').trim().replace(/\s+/g, ' ');
    if (!source) return '';
    if (type === 'phone' || type === 'email') return source;

    const urlMatch = source.match(/((?:https?:\/\/|www\.)[^\s|<>]+)/i);
    if (urlMatch) return urlMatch[1].replace(/[),;]+$/g, '');

    return source;
}

export function normalizeResumeContacts<T extends { portfolio?: string | null; github?: string | null; linkedin?: string | null; headline?: string | null }>(document: T, name?: string | null): T {
    const cleaned = { ...document };
    for (const key of ['portfolio', 'github', 'linkedin'] as const) {
        if (typeof cleaned[key] === 'string') cleaned[key] = cleanResumeContactValue(key, cleaned[key]);
    }
    if (name && cleaned.headline?.trim().toLowerCase() === name.trim().toLowerCase()) cleaned.headline = '';
    return cleaned;
}
