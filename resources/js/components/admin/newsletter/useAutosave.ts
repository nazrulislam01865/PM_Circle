import { useCallback, useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { api, ApiError, errorText } from './api';
import type { Automation, NewsletterSettings } from './types';

export type SaveState = {
    status: 'saved' | 'saving' | 'error' | 'conflict';
    message?: string;
};

/** Debounced, strictly ordered saving. A newer version from someone else stops saving instead of being overwritten. */
export function useAutosave(
    initial: NewsletterSettings,
    initialVersion: number,
) {
    const [settings, setSettings] = useState(initial);
    const [state, setState] = useState<SaveState>({ status: 'saved' });
    const latest = useRef(initial);
    const version = useRef(initialVersion);
    const dirty = useRef(false);
    const blocked = useRef(false);
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const active = useRef<Promise<boolean> | null>(null);

    const flush = useCallback((): Promise<boolean> => {
        clearTimeout(timer.current);
        active.current ??= (async () => {
            while (dirty.current && !blocked.current) {
                dirty.current = false;
                setState({ status: 'saving' });
                try {
                    const mode = latest.current.mode;
                    const saved = await api<{
                        version: number;
                        automation: Automation;
                    }>('/settings', 'PUT', {
                        version: version.current,
                        settings: latest.current,
                    });
                    version.current = saved.version;
                    setState({ status: 'saved' });
                    // The next slot, the estimates and the readiness checks all depend on the saved settings.
                    if (!dirty.current && mode === latest.current.mode)
                        router.reload({
                            only: ['automation', 'estimate', 'readiness'],
                        });
                } catch (error) {
                    const conflict =
                        error instanceof ApiError && error.status === 409;
                    blocked.current = conflict;
                    dirty.current = true;
                    setState({
                        status: conflict ? 'conflict' : 'error',
                        message: errorText(error),
                    });
                    return false;
                }
            }
            return !blocked.current;
        })().finally(() => {
            active.current = null;
        });
        return active.current;
    }, []);

    const update = useCallback(
        (changes: Partial<NewsletterSettings>) => {
            latest.current = { ...latest.current, ...changes };
            setSettings(latest.current);
            dirty.current = true;
            if (blocked.current) return;
            setState({ status: 'saving' });
            clearTimeout(timer.current);
            timer.current = setTimeout(() => {
                void flush();
            }, 600);
        },
        [flush],
    );

    useEffect(() => {
        // Leaving the page must not lose the last change that is still waiting for the timer.
        const leave = () => {
            clearTimeout(timer.current);
            if (dirty.current && !blocked.current && !active.current) {
                dirty.current = false;
                void api(
                    '/settings',
                    'PUT',
                    { version: version.current, settings: latest.current },
                    true,
                ).catch(() => {});
            }
        };
        window.addEventListener('pagehide', leave);
        return () => {
            window.removeEventListener('pagehide', leave);
            leave();
        };
    }, []);

    return { settings, update, flush, state };
}
