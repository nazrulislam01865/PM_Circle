let fullStyles: Promise<void> | undefined;

/** The guest CSS is a projection of the full stylesheet, not a different design system.
 * Before another page resolves, install the complete stylesheet and remove the projection.
 * A full initial load has no marker and never fetches another stylesheet.
 */
export function ensureFullPageStyles(): Promise<void> {
    if (typeof document === 'undefined') return Promise.resolve();
    const marker = document.querySelector<HTMLMetaElement>('meta[name="pm-homepage-full-css"]');
    if (!marker) return Promise.resolve();
    if (fullStyles) return fullStyles;
    const href = marker.content;
    const guestHref = marker.dataset.guestCss;
    fullStyles = new Promise<void>((resolve, reject) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        const onError = () => {
            link.remove();
            fullStyles = undefined;
            reject(new Error('Unable to load page styles. Please retry the navigation.'));
        };
        link.addEventListener('error', onError, { once: true });
        link.addEventListener('load', () => {
            link.removeEventListener('error', onError);
            if (guestHref) {
                const guestUrl = new URL(guestHref, document.baseURI).href;
                for (const previous of document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')) {
                    if (previous !== link && previous.href === guestUrl) previous.remove();
                }
            }
            marker.remove();
            resolve();
        }, { once: true });
        const guestUrl = guestHref ? new URL(guestHref, document.baseURI).href : null;
        const guestLink = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).find(previous => previous.href === guestUrl);
        document.head.insertBefore(link, guestLink ?? null);
    });
    return fullStyles;
}
