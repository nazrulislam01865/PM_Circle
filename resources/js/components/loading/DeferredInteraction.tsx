import { Component, Suspense, type ReactNode } from 'react';

type Props = { label: string; onClose: () => void; children: ReactNode };

class InteractionErrorBoundary extends Component<Props, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() {
        if (!this.state.failed) return this.props.children;
        return <div className="pm-post-action-error" role="alert">Could not load {this.props.label}. Close this message and refresh the page to try again. <button type="button" className="pm-button pm-button-outline" onClick={this.props.onClose}>Close</button></div>;
    }
}

/** Local error and loading states for interaction-only chunks. No automatic retries or network requests. */
export function DeferredInteraction({ label, onClose, children }: Props) {
    return <InteractionErrorBoundary label={label} onClose={onClose}><Suspense fallback={<div role="status" className="pm-post-action-notice">Loading {label}... <button type="button" className="pm-button pm-button-outline" onClick={onClose}>Cancel</button></div>}>{children}</Suspense></InteractionErrorBoundary>;
}
