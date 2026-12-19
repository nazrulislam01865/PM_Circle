import { useEffect, useRef, useState } from 'react';
import { requestKey } from '@/lib/request-key';
import { api, errorText, followRun } from './api';
import type { Run } from './types';

/** One real draft, followed by the studio page so that closing the popup does not lose its progress. */
export function useDraftRun() {
    const [run, setRun] = useState<Run | null>(null);
    const [working, setWorking] = useState(false);
    const [waiting, setWaiting] = useState(false);
    const [error, setError] = useState('');
    const key = useRef(requestKey());
    const mounted = useRef(true);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    function clear() {
        setRun(null);
        setWaiting(false);
        setError('');
    }

    async function start() {
        if (working) return;
        clear();
        setWorking(true);
        try {
            const started = await api<{ run: number }>('/drafts', 'POST', {
                topic: null,
                key: key.current,
            });
            const finished = await followRun(started.run, (current, stuck) => {
                if (!mounted.current) return false;
                setRun(current);
                setWaiting(stuck);
                return true;
            });
            if (finished) key.current = requestKey();
            else if (mounted.current)
                setError(
                    'This is taking longer than usual. See Memory & Logs for the result.',
                );
        } catch (failure) {
            if (mounted.current) setError(errorText(failure));
        }
        if (mounted.current) setWorking(false);
    }

    return { run, working, waiting, error, start, clear };
}

export type DraftRun = ReturnType<typeof useDraftRun>;
