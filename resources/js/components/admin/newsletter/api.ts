import { router } from '@inertiajs/react';
import { applicationUrl } from '@/lib/application-url';
import type { Run } from './types';

export class ApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
        /** First validation message per field. */
        readonly fields: Record<string, string> = {},
    ) {
        super(message);
    }
}

/** JSON request to a newsletter endpoint. Throws an ApiError with the first readable message. */
export async function api<T>(
    path: string,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'GET',
    body?: unknown,
    keepalive = false,
): Promise<T> {
    let response: Response;
    try {
        response = await fetch(applicationUrl(`/admin/newsletter${path}`), {
            method,
            keepalive,
            credentials: 'same-origin',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-XSRF-TOKEN': decodeURIComponent(
                    document.cookie
                        .split('; ')
                        .find((item) => item.startsWith('XSRF-TOKEN='))
                        ?.split('=')[1] ?? '',
                ),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
    } catch {
        throw new ApiError(
            'The server could not be reached. Check your connection.',
            0,
        );
    }
    const data = (await response.json().catch(() => null)) as
        | (T & { message?: string; errors?: Record<string, string[]> })
        | null;
    if (response.ok && data) return data;
    const detail = data?.errors
        ? Object.values(data.errors)[0]?.[0]
        : data?.message;
    throw new ApiError(
        response.status === 429
            ? 'Too many requests. Wait a minute and try again.'
            : detail || `The request failed (${response.status}).`,
        response.status,
        Object.fromEntries(
            Object.entries(data?.errors ?? {}).map(([key, messages]) => [
                key,
                messages[0] ?? '',
            ]),
        ),
    );
}

/**
 * Follow a queued run for about four minutes, then leave it to the log. `onUpdate` returns false to stop.
 * The token, cost and review figures on the page are refreshed whenever the run uses tokens or ends.
 */
export async function followRun(
    id: number,
    onUpdate: (run: Run, waiting: boolean) => boolean,
): Promise<Run | null> {
    let misses = 0;
    let tokens = 0;
    for (let check = 0; check < 120; check++) {
        let run: Run | null = null;
        try {
            run = await api<Run>(`/runs/${id}`);
            misses = 0;
        } catch (failure) {
            // The run continues on the server, so a short network problem does not end the live view.
            const status = failure instanceof ApiError ? failure.status : 0;
            const temporary = status === 0 || status === 429 || status >= 500;
            if (!temporary || ++misses > 5) throw failure;
        }
        if (run) {
            if (!onUpdate(run, run.status === 'queued' && check >= 10))
                return null;
            const ended = run.status === 'completed' || run.status === 'failed';
            if (ended || run.tokens !== tokens) {
                tokens = run.tokens;
                router.reload({
                    only: ['estimate', 'pendingReviews', 'readiness', 'overview', 'issues'],
                });
            }
            if (ended) return run;
        }
        await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    return null;
}

export const errorText = (error: unknown) =>
    error instanceof Error ? error.message : 'Something went wrong.';

/** Server timestamps are UTC without a zone marker. */
export function dateTime(value: string | null, timezone?: string): string {
    if (!value) return '';
    const iso = /[zZ]|[+-]\d\d:?\d\d$/.test(value)
        ? value
        : `${value.replace(' ', 'T')}Z`;
    return new Intl.DateTimeFormat('en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: timezone,
    }).format(new Date(iso));
}

/** "Just now" for fresh items, otherwise "Dec 18, 2026 • 08:30 AM" in the newsletter timezone. */
export function shortTime(value: string | null, timezone: string): string {
    if (!value) return '';
    const date = new Date(
        /[zZ]|[+-]\d\d:?\d\d$/.test(value)
            ? value
            : `${value.replace(' ', 'T')}Z`,
    );
    const age = Date.now() - date.getTime();
    if (age >= 0 && age < 300_000) return 'Just now';
    if (age >= 0 && age < 3_600_000)
        return `${Math.floor(age / 60_000)} min ago`;
    const part = (options: Intl.DateTimeFormatOptions) =>
        new Intl.DateTimeFormat('en-US', {
            ...options,
            timeZone: timezone,
        }).format(date);
    return `${part({ month: 'short', day: 'numeric', year: 'numeric' })} • ${part({ hour: '2-digit', minute: '2-digit' })}`;
}

/** Age of a check, such as "3h ago". */
export function ago(value: string): string {
    const minutes = Math.max(
        0,
        Math.floor((Date.now() - new Date(value).getTime()) / 60_000),
    );
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes}m ago`;
    return minutes < 1440
        ? `${Math.floor(minutes / 60)}h ago`
        : `${Math.floor(minutes / 1440)}d ago`;
}
