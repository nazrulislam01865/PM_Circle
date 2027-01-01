import { useCallback, useEffect, useRef, useState } from 'react';
import { applicationUrl } from '@/lib/application-url';
import { defaultResumeLayout, type ResumeLayout } from './resumeLayout';

export type ResumeLayoutControl = { value: ResumeLayout; status: 'idle' | 'saving' | 'saved' | 'error'; canUndo: boolean; change: (next: ResumeLayout, fitted?: boolean) => void; undo: () => void; retry: () => void };

/** The member's length settings. Every change shows at once and is saved shortly after. */
export function useResumeLayout(initial: ResumeLayout = defaultResumeLayout): ResumeLayoutControl {
    const [value, setValue] = useState(initial);
    const [status, setStatus] = useState<ResumeLayoutControl['status']>('idle');
    const [before, setBefore] = useState<ResumeLayout | null>(null);
    const timer = useRef(0);
    const pending = useRef<ResumeLayout | null>(null);
    const send = useCallback(async () => {
        window.clearTimeout(timer.current);
        const layout = pending.current;
        if (!layout) return;
        pending.current = null;
        let ok = false;
        try {
            const response = await fetch(applicationUrl('/dashboard/resume-assistant/layout'), {
                method: 'PUT', cache: 'no-store', credentials: 'same-origin', keepalive: true,
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' },
                body: JSON.stringify({ layout }),
            });
            ok = response.ok;
        } catch { /* Shown as a failed save below. */ }
        // A newer change is waiting, so its own save reports the result.
        if (pending.current) return;
        if (!ok) pending.current = layout;
        setStatus(ok ? 'saved' : 'error');
    }, []);
    const queue = useCallback((next: ResumeLayout) => {
        setValue(next); setStatus('saving');
        pending.current = next;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => void send(), 500);
    }, [send]);
    // Leaving the page must not lose the last choice.
    useEffect(() => () => { void send(); }, [send]);
    return {
        value, status, canUndo: before !== null,
        change: (next, fitted = false) => { setBefore(fitted ? value : null); queue(next); },
        undo: () => { if (before) { setBefore(null); queue(before); } },
        retry: () => { setStatus('saving'); void send(); },
    };
}
