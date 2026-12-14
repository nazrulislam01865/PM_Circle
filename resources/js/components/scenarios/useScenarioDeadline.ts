import { useSyncExternalStore } from 'react';
import { remainingScenarioSeconds, scenarioIsClosed } from './scenarioDeadline';

// One local clock for all visible scenarios. No polling or server requests.
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
let now = Date.now();
function subscribe(listener: () => void) {
    listeners.add(listener);
    if (timer === undefined) {
        now = Date.now();
        timer = setInterval(() => {
            now = Date.now();
            listeners.forEach(notify => notify());
        }, 1000);
    }
    return () => {
        listeners.delete(listener);
        if (!listeners.size && timer !== undefined) {
            clearInterval(timer);
            timer = undefined;
        }
    };
}
const noSubscribe = () => () => {};
const readNow = () => timer === undefined ? Date.now() : now;
const hasDeadline = (status: string, expiry?: string | null) => status === 'published' && (remainingScenarioSeconds(expiry, Date.now()) ?? 0) > 0;

export function useScenarioRemaining(status: string, expiry?: string | null) {
    return useSyncExternalStore(hasDeadline(status, expiry) ? subscribe : noSubscribe,
        () => status === 'closed' ? 0 : remainingScenarioSeconds(expiry, readNow()), () => null);
}

/** Consumers of the closed flag only rerender when the deadline is crossed. */
export function useScenarioClosed(status: string, expiry?: string | null) {
    return useSyncExternalStore(hasDeadline(status, expiry) ? subscribe : noSubscribe,
        () => scenarioIsClosed(status, expiry, readNow()), () => status === 'closed');
}
