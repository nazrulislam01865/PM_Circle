import catalogue from './ai-failure-messages.json';

const messages: Record<string, string> = catalogue.messages;
const stages: Record<string, string> = catalogue.stages;
const lookup = (map: Record<string, string>, key: string) => Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined;

/** Translate only known, sanitized diagnostic identifiers. Never echo an unknown provider code. */
export function aiFailureMessage(code?: string | null, stored?: string | null): string {
    let parts = (code ?? '').split(':').filter(Boolean);
    let stage: string | undefined;
    if (stored) {
        try {
            const details = JSON.parse(stored) as {issues?: unknown; stage?: unknown; stop?: unknown} | null;
            if (details && typeof details === 'object') {
                if (typeof details.stage === 'string') stage = lookup(stages, details.stage);
                if (Array.isArray(details.issues)) parts.push(...details.issues.filter((value): value is string => typeof value === 'string'));
                if (typeof details.stop === 'string') parts.push(details.stop);
            }
        } catch { /* Legacy diagnostic record. */ }
    }
    const explanations = [...new Set(parts.map(part => lookup(messages, part)).filter((part): part is string => Boolean(part)))];
    return [stage, ...(explanations.length ? explanations : [messages.UNKNOWN_CAUSE])].filter(Boolean).join(' · ');
}

/** Humanize known internal health codes without changing normal display labels. */
export function aiStatusMessage(value: string): string {
    return ({failed:'Failed',completed:'Completed',provider_status_unknown:'Awaiting confirmation',queued:'Queued',running:'Processing'} as Record<string,string>)[value] ?? lookup(messages, value) ?? (/^[A-Z][A-Z0-9_]*(?::[A-Z0-9_]+)*$/.test(value) ? aiFailureMessage(value) : value);
}
