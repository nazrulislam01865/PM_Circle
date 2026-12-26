import { RegistryTable } from './WorkspaceNavigation';

export type ProviderUsage = {
    calls: number;
    throttled: number;
    unknown_outcomes: number;
    unknown_usage: number;
    cached_tokens: number | null;
    average_latency_ms: number | null;
    by_feature: { feature_code: string; operation: string; calls: number; successful_http: number; throttled: number }[];
};

const featureNames: Record<string, string> = {
    pmp_explain: 'PMP explanation', pmp_followup: 'PMP follow-up', ask_ai: 'Ask AI',
    lesson_ai_assistant: 'Course AI', course_starting_point: 'Course recommendations',
    resume_analyze: 'Resume review', resume_rewrite: 'Resume writing', resume_extract: 'Resume extraction',
    interview_answer_review: 'Interview review', scenario_generate: 'Daily Challenge',
    daily_challenge_review: 'Challenge assessment', scenario_review: 'Scenario review',
    scenario_comment_review: 'Scenario comment review', trend_draft: 'Career Trends',
    newsletter_scan: 'Newsletter scan', newsletter_write: 'Newsletter writing', content_translate: 'Website translation',
};
const operationNames: Record<string, string> = { generation: 'Generation', safety: 'Safety screening', research: 'Research', image: 'Image', diagnostic: 'Connection test', other: 'Other' };
const number = (value: number | null) => value === null ? 'Not reported' : value.toLocaleString();

export function AiProviderUsageOverview({ usage, retries, unknownRequests }: { usage: ProviderUsage; retries: number; unknownRequests: number }) {
    return <section className="pm-admin-panel pm-ai-admin-section">
        <div className="pm-ai-admin-section-heading"><h2>Provider activity</h2><p>Actual recorded HTTP attempts in the last 30 days, including failed calls. Historical calls before tracking started are not backfilled.</p></div>
        <div className="pm-ai-admin-ceilings">
            {[
                ['Recorded API attempts', number(usage.calls)],
                ['Provider HTTP 429 responses', number(usage.throttled)],
                ['Average HTTP latency', usage.average_latency_ms === null ? 'Not available' : `${number(usage.average_latency_ms)} ms`],
                ['Provider-cached input tokens', number(usage.cached_tokens)],
                ['Additional execution attempts', number(retries)],
                ['Requests awaiting reconciliation', number(unknownRequests)],
            ].map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}
        </div>
        {usage.calls > 0 ? <>
            <RegistryTable columns={['Feature','Operation','API attempts','HTTP success','HTTP 429']} rows={usage.by_feature.map(row=>[featureNames[row.feature_code] ?? row.feature_code.replaceAll('_',' '),operationNames[row.operation] ?? row.operation,number(row.calls),number(row.successful_http),number(row.throttled)])}/>
            <p className="pm-admin-hint">{number(usage.unknown_outcomes)} transport attempts have no confirmed HTTP response. Usage was unavailable for {number(usage.unknown_usage)} attempts. HTTP success is not the same as validated AI output.</p>
        </> : <p className="pm-admin-hint">No provider attempts have been recorded yet. This report does not initiate a connection test.</p>}
        <p className="pm-admin-hint">Provider-cached tokens are not cached answers. New answer reuse remains disabled until a billing policy is approved. Credits and costs above are from the existing request ledger, not these transport counts.</p>
    </section>;
}
