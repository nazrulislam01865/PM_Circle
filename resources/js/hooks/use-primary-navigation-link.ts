import { Link } from '@inertiajs/react';
import { useSyncExternalStore } from 'react';
import { listenToMediaQuery } from '@/lib/mediaQuery';

// Compact/touch navigation uses ordinary GET anchors so a tap can navigate
// without depending on an Inertia history update. Desktop retains SPA visits.
const query = typeof window === 'undefined' ? null : window.matchMedia('(max-width: 1050px), (hover: none) and (pointer: coarse)');
const listeners = new Set<() => void>();
let stopListening: (() => void) | undefined;
const subscribe = (notify: () => void) => {
    listeners.add(notify);
    if (query && !stopListening) stopListening = listenToMediaQuery(query, () => listeners.forEach(listener => listener()));
    return () => {
        listeners.delete(notify);
        if (!listeners.size) { stopListening?.(); stopListening = undefined; }
    };
};
const snapshot = () => query?.matches ?? false;
const serverSnapshot = () => false;

/** Use for primary GET destinations only, never for mutations such as logout. */
export function usePrimaryNavigationLink() {
    return useSyncExternalStore(subscribe, snapshot, serverSnapshot) ? 'a' as const : Link;
}
