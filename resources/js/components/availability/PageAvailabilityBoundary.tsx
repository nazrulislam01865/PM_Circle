import { router } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { blockedPage, discoveryLinkStyles, usePageVisibility } from './pageVisibility';

export function PageAvailabilityDialog({ reason, onClose }: { reason: string | null; onClose: () => void }) {
    return <Dialog open={reason !== null} onOpenChange={open => { if (!open) onClose(); }}>
        <DialogContent className="pm-member-policy-dialog"><DialogHeader><DialogTitle>Page unavailable</DialogTitle><DialogDescription>{reason}</DialogDescription></DialogHeader><DialogFooter><DialogClose asChild><button type="button" className="pm-button pm-button-outline">Close</button></DialogClose></DialogFooter></DialogContent>
    </Dialog>;
}

/** One shared guard for contextual links and programmatic GET visits; server remains authoritative. */
export function PageAvailabilityBoundary() {
    const { rules } = usePageVisibility();
    const styles = useMemo(() => discoveryLinkStyles(rules, typeof window === 'undefined' ? 'https://pmwaypoint.local' : window.location.origin), [rules]);
    const [reason, setReason] = useState<string | null>(null);
    useEffect(() => {
        if (!rules.length) return;
        const check = (href: string | URL) => blockedPage(rules, href, window.location.origin);
        const click = (event: MouseEvent) => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
            const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
            if (!anchor || anchor.target === '_blank' || anchor.hasAttribute('download')) return;
            const blocked = check(anchor.href);
            if (blocked) { event.preventDefault(); event.stopPropagation(); setReason(blocked.reason); }
        };
        document.addEventListener('click', click, true);
        const stop = router.on('before', event => {
            if (event.detail.visit.method.toLowerCase() !== 'get') return;
            const blocked = check(event.detail.visit.url);
            if (blocked) { setReason(blocked.reason); return false; }
        });
        return () => { document.removeEventListener('click', click, true); stop(); };
    }, [rules]);
    // Parameterized detail routes cannot be represented by exact CSS href selectors.
    // Only run this observer when a disabled detail rule exists; contextual references stay clickable.
    const detailRules = useMemo(() => rules.filter(rule => rule.paths.some(path => path.includes('{'))), [rules]);
    useEffect(() => {
        if (!detailRules.length) return;
        const marker = 'data-pm-hidden-page-link';
        const scan = (root: Element) => {
            const anchors = root.matches('a[href]') ? [root, ...root.querySelectorAll('a[href]')] : Array.from(root.querySelectorAll('a[href]'));
            for (const anchor of anchors) {
                const href = anchor.getAttribute('href');
                const contextual = anchor.closest('p, .pm-rich-text, [data-page-reference], .pm-brand');
                anchor.toggleAttribute(marker, Boolean(href && !contextual && blockedPage(detailRules, href, window.location.origin)));
            }
        };
        scan(document.body);
        const observer = new MutationObserver(records => {
            for (const record of records) {
                if (record.type === 'attributes' && record.target instanceof Element) {
                    scan(record.target);
                } else for (const node of record.addedNodes) {
                    if (node instanceof Element) scan(node);
                }
            }
        });
        observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
        return () => {
            observer.disconnect();
            document.querySelectorAll(`[${marker}]`).forEach(anchor => anchor.removeAttribute(marker));
        };
    }, [detailRules]);
    return <>{styles && <style>{styles}</style>}{detailRules.length > 0 && <style>{'a[data-pm-hidden-page-link] { display: none !important; }'}</style>}<PageAvailabilityDialog reason={reason} onClose={() => setReason(null)}/></>;
}
