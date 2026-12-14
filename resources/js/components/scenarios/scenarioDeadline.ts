/** All scenario deadlines use the persisted expiry, not a generated duration. */
export function remainingScenarioSeconds(expiresAt: string | null | undefined, now: number): number | null {
    if (!expiresAt) return null;
    const deadline = Date.parse(expiresAt);
    return Number.isFinite(deadline) ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;
}

export function scenarioIsClosed(status: string, expiresAt: string | null | undefined, now: number): boolean {
    return status === 'closed' || remainingScenarioSeconds(expiresAt, now) === 0;
}

export function formatScenarioCountdown(seconds: number): string {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor(seconds / 3600) % 24;
    const minutes = Math.floor(seconds / 60) % 60;
    const remainder = seconds % 60;
    const pad = (value: number) => String(value).padStart(2, '0');
    const duration = `${pad(days)}d : ${pad(hours)}h : ${pad(minutes)}m : ${pad(remainder)}s`;
    return days > 0 ? `${days} ${days === 1 ? 'day' : 'days'} remaining (${duration})` : duration;
}
