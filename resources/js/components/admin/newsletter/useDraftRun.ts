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

    /** A changed brief is a new request; the same one is never charged twice. */
    const renew = () => {
        key.current = requestKey();
    };

    async function start(topic: string | null = null, angle: string | null = null) {
        if (working) return;
        clear();
        setWorking(true);
        try {
            const started = await api<{ run: number }>('/drafts', 'POST', {
                topic,
                angle,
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
                    'This is taking longer than usual. See History & sources for the result.',
                );
        } catch (failure) {
            if (mounted.current) setError(errorText(failure));
        }
        if (mounted.current) setWorking(false);
    }

    return { run, working, waiting, error, start, clear, renew };
}

export type DraftRun = ReturnType<typeof useDraftRun>;
