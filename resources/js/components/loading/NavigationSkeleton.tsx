import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import { destinationLayout, normalizedPath, renderLayout, skeletons } from './skeletonLayout';

const DELAY = 250;
const TABS = '.tabs, .co-nav, .side-nav, .co-outline, .pm-member-settings-tabs, .pm-workspace-tabs, .pm-dc-tabs, .pm-insights-tabs, .pm-course-content-tabs, .pm-acs-stepbar';
const MAIN = '#admin-main, #main-content, .pm-page-shell > main, .pm-auth-main, .pm-exam-taking .pm-exam-take-body, main';
const STICKY_HEADERS = '.pm-member-compact-header, .pm-admin-topbar, .pm-v2-offer-bar, .pm-v2-header, .pm-site-header, .pm-exam-examhead';

/** A single observer of foreground Inertia GET visits. Never initiates a request. */
export function NavigationSkeleton() {
    useEffect(() => {
        document.getElementById('pm-initial-loading')?.remove();
        let currentId: string | null = null;
        let timer: number | undefined;
        let overlay: HTMLElement | null = null;
        let restore: (() => void) | undefined;

        const clear = () => {
            if (timer !== undefined) window.clearTimeout(timer);
            timer = undefined;
            currentId = null;
            overlay?.remove();
            overlay = null;
            restore?.();
            restore = undefined;
        };

        // Switching tabs keeps the page in place, so no placeholder is drawn over it.
        let fromTabs = false;
        const noteTabs = (event: MouseEvent) => {
            fromTabs = event.target instanceof Element && event.target.closest(TABS) !== null;
        };
        document.addEventListener('click', noteTabs, true);

        const start = router.on('start', ({ detail: { visit } }) => {
            // Exclude background reloads, prefetching, mutations, and silent visits.
            // Do not interrupt an unrelated foreground visit when polling starts.
            if (visit.prefetch || !visit.showProgress || visit.async) return;
            clear();
            if (visit.method !== 'get' || fromTabs) return;
            const from = new URL(window.location.href);
            const to = visit.url;
            if (to.origin !== from.origin || (normalizedPath(from) === normalizedPath(to) && from.search === to.search)) return;
            const layout = destinationLayout(to);
            if (!layout) return; // Unknown routes retain the existing progress indicator.
            const samePage = normalizedPath(from) === normalizedPath(to);
            const filter = samePage ? skeletons.filters[layout] : undefined;
            if (samePage && !filter) return; // Keep forms, tabs and exam state visible.
            if (!samePage && (visit.only.length || visit.except.length)) return;
            currentId = visit.id;
            const id = visit.id;
            timer = window.setTimeout(() => {
                timer = undefined;
                if (currentId !== id) return;
                const target = document.querySelector<HTMLElement>(filter?.[0] ?? MAIN);
                if (!target || !target.isConnected || target.closest('[inert]')) return;
                const bounds = target.getBoundingClientRect();
                if (bounds.width < 80 || bounds.bottom <= 0 || bounds.top >= window.innerHeight) return;
                const previousBusy = target.getAttribute('aria-busy');
                const previousInert = target.inert;
                const focused = target.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
                const layer = document.createElement('div');
                layer.className = `pm-sk-overlay${filter ? ' pm-sk-overlay-results' : ''}${target.closest('.pm-member-shell') ? ' pm-sk-member' : ''}`;
                const status = document.createElement('span');
                status.className = 'pm-sk-status';
                status.setAttribute('role', 'status');
                status.textContent = filter ? 'Loading results' : 'Loading page';
                layer.append(status, renderLayout(filter?.[1] ?? layout, Boolean(filter)));
                overlay = layer;
                document.body.append(layer);
                target.setAttribute('aria-busy', 'true');
                target.inert = true;
                // Measure only while the skeleton is visible; preserve the actual page DOM and scroll.
                const position = () => {
                    if (!target.isConnected) { clear(); return; }
                    const rect = target.getBoundingClientRect();
                    let top = Math.max(0, rect.top);
                    for (const header of document.querySelectorAll<HTMLElement>(STICKY_HEADERS)) {
                        const headerRect = header.getBoundingClientRect();
                        if (headerRect.top <= top && headerRect.bottom > top && headerRect.right > rect.left && headerRect.left < rect.right) top = headerRect.bottom;
                    }
                    const left = Math.max(0, rect.left);
                    const right = Math.min(window.innerWidth, rect.right);
                    const bottom = filter ? Math.min(window.innerHeight, rect.bottom) : window.innerHeight;
                    layer.style.top = `${top}px`;
                    layer.style.left = `${left}px`;
                    layer.style.width = `${Math.max(0, right - left)}px`;
                    layer.style.height = `${Math.max(0, bottom - top)}px`;
                };
                const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(position);
                restore = () => {
                    resize?.disconnect();
                    window.removeEventListener('resize', position);
                    window.removeEventListener('scroll', position, true);
                    target.inert = previousInert;
                    if (previousBusy === null) target.removeAttribute('aria-busy');
                    else target.setAttribute('aria-busy', previousBusy);
                    if (focused?.isConnected && document.activeElement === document.body) focused.focus({ preventScroll: true });
                };
                resize?.observe(target);
                window.addEventListener('resize', position, { passive: true });
                window.addEventListener('scroll', position, { passive: true, capture: true });
                position();
            }, DELAY);
        });
        // Inertia 3 assigns a unique visit ID. Late completion of an older visit cannot clear a newer one.
        const finish = router.on('finish', ({ detail }) => { if (detail.visit.id === currentId) clear(); });
        const navigate = router.on('navigate', ({ detail }) => {
            if (detail.visitId === currentId || !detail.visitId) clear();
        });
        window.addEventListener('pagehide', clear);
        return () => { document.removeEventListener('click', noteTabs, true); start(); finish(); navigate(); window.removeEventListener('pagehide', clear); clear(); };
    }, []);
    return null;
}
