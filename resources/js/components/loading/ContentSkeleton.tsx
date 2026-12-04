import { useEffect, useRef } from 'react';
import { renderLayout, skeletons } from './skeletonLayout';

/** Use an existing loading state for inline requests, never start a new request. */
export function ContentSkeleton({ fragment, label = 'Loading content' }: { fragment: string; label?: string }) {
    const container = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const host = container.current;
        if (!host || !skeletons.fragments[fragment]) return;
        let layout: HTMLElement | undefined;
        const timer = window.setTimeout(() => {
            layout = renderLayout(fragment, true);
            host.append(layout);
        }, 250);
        return () => { window.clearTimeout(timer); layout?.remove(); };
    }, [fragment]);
    return <div className="pm-sk-inline" role="status"><span className="pm-sk-status">{label}</span><div ref={container} /></div>;
}
