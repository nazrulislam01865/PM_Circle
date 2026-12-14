/** Shared navigation and review eligibility for Insights drafts. */
export const insightReviewListPath = '/admin/ai/insights?section=reports&list=review';

type ReviewState = { status: string; request_status?: string | null; has_payload?: boolean };

export function isProviderUnconfirmed(draft: ReviewState): boolean {
    return draft.request_status === 'provider_status_unknown';
}

export function canReviewInsight(draft: ReviewState): boolean {
    return draft.status === 'pending_review' && !!draft.has_payload &&
        !['reserved', 'queued', 'running', 'provider_status_unknown'].includes(draft.request_status ?? '');
}
