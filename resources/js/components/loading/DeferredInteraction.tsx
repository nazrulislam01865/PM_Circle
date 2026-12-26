import { Component, Suspense, type ReactNode } from 'react';

type Props = { label: string; onClose: () => void; children: ReactNode; overlay?: boolean };

class InteractionErrorBoundary extends Component<Props, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() {
        if (!this.state.failed) return this.props.children;
        const message = <div className="pm-post-action-error" role="alert">Could not load {this.props.label}. Close this message and refresh the page to try again. <button type="button" className="pm-button pm-button-outline" onClick={this.props.onClose}>Close</button></div>;
        return this.props.overlay ? <div className="pm-deferred-overlay">{message}</div> : message;
    }
}

/** Local error and loading states for interaction-only chunks. No automatic retries or network requests.
 *  With `overlay`, the loading/error notice is shown centered over the page instead of inline, so it never
 *  pushes the surrounding UI (e.g. the post reaction row) around while a lazy chunk loads. */
export function DeferredInteraction({ label, onClose, children, overlay }: Props) {
    const notice = <div role="status" className="pm-post-action-notice">Loading {label}... <button type="button" className="pm-button pm-button-outline" onClick={onClose}>Cancel</button></div>;
    const fallback = overlay ? <div className="pm-deferred-overlay">{notice}</div> : notice;
    return <InteractionErrorBoundary label={label} onClose={onClose} overlay={overlay}><Suspense fallback={fallback}>{children}</Suspense></InteractionErrorBoundary>;
}
