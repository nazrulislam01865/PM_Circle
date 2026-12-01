/** Older WebKit exposes addListener rather than the EventTarget methods. */
export function listenToMediaQuery(query: MediaQueryList, callback: (event: MediaQueryListEvent) => void): () => void {
    if (typeof query.addEventListener === 'function') {
        query.addEventListener('change', callback);
        return () => query.removeEventListener('change', callback);
    }
    if (typeof query.addListener === 'function') {
        query.addListener(callback);
        return () => query.removeListener(callback);
    }
    return () => {};
}
