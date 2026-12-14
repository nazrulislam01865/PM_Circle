import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import { useRef, useState } from 'react';

/** Both library and details use the same existing, member-scoped save endpoints. */
export function useScenarioBookmark(id: number, saved: boolean, canInteract: boolean, onJoin: (action: string) => void) {
    const lock = useRef(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const toggle = () => {
        if (!canInteract) { onJoin('save a scenario'); return; }
        if (lock.current) return;
        lock.current = true;
        setBusy(true);
        setError('');
        const fail = () => setError('Unable to update your saved scenario. Please try again.');
        const options = {
            preserveScroll: true,
            preserveState: true,
            onError: fail,
            onHttpException: () => { fail(); return false as const; },
            onNetworkError: () => { fail(); return false as const; },
            onFinish: () => { lock.current = false; setBusy(false); },
        };
        const url = applicationUrl(`/scenarios/${id}/bookmark`);
        if (saved) router.delete(url, options);
        else router.post(url, {}, options);
    };
    // The refreshed server prop is authoritative, including after removing a saved item.
    return { busy, error, toggle };
}
