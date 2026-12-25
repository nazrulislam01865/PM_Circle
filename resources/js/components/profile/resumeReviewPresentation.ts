export function resumeReviewPending(status: string): boolean {
    return ['queued', 'running', 'reserved', 'provider_status_unknown'].includes(status);
}

export function resumeReviewMessage(code?: string, serverMessage?: string): string {
    switch (code) {
        case 'CONTENT_REJECTED': case 'AI_REFUSED': return 'The AI safety check could not approve this review. Check the résumé for unrelated instructions or inappropriate content, then try again.';
        case 'OUTPUT_TRUNCATED': case 'INCOMPLETE_AI_RESPONSE': case 'INVALID_AI_RESPONSE': return 'The AI response was incomplete. Try again, or review a shorter résumé.';
        case 'MODERATION_UNAVAILABLE': case 'MODERATION_RATE_LIMITED': return 'The AI safety check is temporarily unavailable. Try again shortly.';
        case 'PROVIDER_AUTH_FAILED': case 'PROVIDER_PERMISSION_DENIED': case 'PROVIDER_MODEL_NOT_FOUND': case 'PROVIDER_QUOTA_EXHAUSTED': return 'The AI service is not configured or available for this review. Contact support if this continues.';
        case 'PROVIDER_RATE_LIMITED': case 'RATE_LIMITED': return 'The AI service is busy. Try again shortly.';
        case 'RECONCILING': case 'PROVIDER_STATUS_UNKNOWN': return 'The previous AI request is still being checked. You can start a new one in about 2 minutes.';
        case 'PROVIDER_UNAVAILABLE': return 'The AI service could not be reached. No AI credits were charged. Try again shortly.';
        case 'QUEUE_JOB_FAILED': case 'QUEUE_TIMEOUT': case 'AI_PROCESSING_FAILED': return 'The review could not be processed. Try again. Contact support if this continues.';
        default: return serverMessage || 'The review could not be completed. Please try again.';
    }
}

const sections = [['strengths','Strengths'], ['improvements','Areas to improve'], ['role_alignment','Role alignment'], ['disclaimer','Important note']] as const;
export function resumeReviewSections(result?: Record<string, string | string[] | number>) {
    return sections.flatMap<{key:string; title:string; value:string | string[]}>(([key,title]) => {
        const value = result?.[key];
        if (typeof value === 'string' && value.trim()) return [{key,title,value}];
        if (Array.isArray(value)) {
            const items = value.filter(item => typeof item === 'string' && item.trim());
            if (items.length) return [{key,title,value:items}];
        }
        return [];
    });
}
