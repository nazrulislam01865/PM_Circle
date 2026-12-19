import { useStudioActions } from './NewsletterStudio';
import { useAdminAccess } from '@/lib/admin-access';
import type { Automation, Estimate, NewsletterSettings } from './types';

/** Articles a month: the planned slots in Auto Mode, or the drafts really started in the last 30 days. */
export function monthlyArticles(
    settings: NewsletterSettings,
    estimate: Estimate,
    today = new Date(),
): number {
    if (settings.mode === 'manual') return estimate.manualRuns;
    const perDay = Math.min(settings.times.length, settings.max_posts_per_day);
    if (settings.schedule_type === 'weekly')
        return (perDay * settings.weekdays.length * 52) / 12;
    const from = today.toISOString().slice(0, 10);
    const to = new Date(today.getTime() + 30 * 86400000)
        .toISOString()
        .slice(0, 10);
    return (
        perDay *
        settings.dates.filter((date) => date >= from && date <= to).length
    );
}

/** Null until both model prices are published. */
export function articleCost(
    settings: NewsletterSettings,
    estimate: Estimate,
): number | null {
    if (estimate.scanRate === null || estimate.writeRate === null) return null;
    return (
        estimate.scan * estimate.scanRate +
        estimate.write * estimate.writeRate +
        (settings.hero ? (estimate.imageCost ?? 0) : 0)
    );
}

/** The protections that are really on under these settings. */
export function safeguards(settings: NewsletterSettings): string[] {
    return [
        `${settings.cooldown_days}-day deduplication`,
        `${settings.confidence}% confidence gate`,
        `$${settings.monthly_cap} monthly cost cap`,
        `${settings.max_posts_per_day} posts a day limit`,
        settings.exclusions.some((item) => item.active) && 'content exclusions',
        settings.mode === 'auto' && 'no-news fallback',
        settings.verified_urls && 'live source check',
        settings.max_retries > 0 && 'bounded retries',
        settings.hero && settings.cover_fallback && 'fallback cover',
    ].filter((item): item is string => !!item);
}

const money = (value: number) =>
    value > 0 && value < 0.01
        ? `$${value.toFixed(4)}`
        : `$${value.toFixed(2)}`;

export function SummaryCard({
    settings,
    estimate,
    automation,
}: {
    settings: NewsletterSettings;
    estimate: Estimate;
    automation: Automation;
}) {
    const {
        simulate,
        automation: openAutomation,
        simulating,
        draftTokens,
    } = useStudioActions();
    const { can } = useAdminAccess();
    const topics = settings.topics.filter((topic) => topic.active).length;
    const total = estimate.scan + estimate.write;
    const each = articleCost(settings, estimate);
    const articles = monthlyArticles(settings, estimate);
    const cost = each === null ? null : each * articles;
    const imagesUnknown = settings.hero && estimate.imageCost === null;
    const costText =
        cost === null
            ? 'Price not set'
            : `~${money(cost)} / mo${imagesUnknown ? ' + images' : ''}`;
    const used = Math.min(100, (estimate.spent / settings.monthly_cap) * 100);
    const protections = safeguards(settings);
    return (
        <aside
            className="nl-card nl-summary"
            aria-label="Configuration and token summary"
        >
            <div className="nl-summary-title">
                <h2>Configuration &amp; token summary</h2>
                <span
                    className="nl-mono"
                    title="Share of the last 100 runs that failed"
                >
                    {estimate.runs
                        ? `${Math.ceil((100 * estimate.failed) / estimate.runs)}% Fail`
                        : 'No runs'}
                </span>
            </div>
            <dl>
                <div>
                    <dt>Mode</dt>
                    <dd>
                        {settings.mode === 'auto'
                            ? 'Auto mode (scheduled)'
                            : 'Manual (Research & Review)'}
                    </dd>
                </div>
                <div>
                    <dt>Active topics</dt>
                    <dd>
                        {topics} {topics === 1 ? 'topic' : 'topics'}
                        {settings.rotation ? ' (Round-Robin)' : ''}
                    </dd>
                </div>
                <div>
                    <dt>Cooldown window</dt>
                    <dd className="is-blue">
                        {settings.cooldown_days} Days ({settings.breaking ? 3 : 2}
                        -Layer)
                    </dd>
                </div>
                <div>
                    <dt>Zero-failure protections</dt>
                    <dd
                        className="is-green"
                        title={protections.join(', ')}
                    >
                        {protections.length} active safeguards
                    </dd>
                </div>
                <div>
                    <dt>Monthly cap</dt>
                    <dd className="nl-mono">${settings.monthly_cap} / mo</dd>
                </div>
                <div>
                    <dt>Spent this month</dt>
                    <dd className="nl-mono">
                        {/* One article costs about a cent, so small totals need more digits to show a change. */}
                        {estimate.spent > 0 && estimate.spent < 10
                            ? `$${estimate.spent.toFixed(4)}`
                            : money(estimate.spent)}
                    </dd>
                </div>
                <div>
                    <dt>Tokens this month</dt>
                    <dd
                        className="nl-mono"
                        title="Articles, cover images and connection tests"
                    >
                        {estimate.monthTokens.toLocaleString('en-US')}
                    </dd>
                </div>
                <div>
                    <dt>
                        {draftTokens === null ? 'Last article' : 'Current Draft'}
                    </dt>
                    <dd
                        className={`nl-mono${draftTokens === null ? '' : ' is-blue'}`}
                    >
                        {draftTokens !== null
                            ? `${draftTokens.toLocaleString('en-US')} tokens...`
                            : estimate.lastTokens === null
                              ? 'None yet'
                              : `${estimate.lastTokens.toLocaleString('en-US')} tokens`}
                    </dd>
                </div>
            </dl>
            <div className="nl-estimate">
                <div>
                    <strong>Est. tokens / article</strong>
                    <span
                        className="nl-mono"
                        title={
                            estimate.measured
                                ? 'Average of recent runs'
                                : 'Calculated from your prompts, lists and word range until real runs are measured'
                        }
                    >
                        ~{total.toLocaleString('en-US')}
                    </span>
                </div>
                <div>
                    <strong>Est. cost / article</strong>
                    <span className="nl-mono">
                        {each === null
                            ? 'Price not set'
                            : `~${money(each)}${imagesUnknown ? ' + image' : ''}`}
                    </span>
                </div>
                <div>
                    <strong>Est. monthly cost</strong>
                    <span
                        className="nl-mono is-blue"
                        title={
                            settings.mode === 'manual'
                                ? `${articles} manual drafts started in the last 30 days`
                                : `About ${Math.round(articles)} planned slots a month`
                        }
                    >
                        {costText}
                    </span>
                </div>
                <div
                    className="nl-bar"
                    role="img"
                    aria-label={`${used.toFixed(1)}% of the monthly cap is spent`}
                >
                    <span
                        style={{
                            width: `${used > 0 ? Math.max(1.5, used) : 0}%`,
                        }}
                    />
                </div>
                <p>
                    {estimate.measured
                        ? `Measured from recent runs.`
                        : estimate.writeMeasured
                          ? 'Writing is measured from recent runs. The news scan is calculated until one runs.'
                          : 'Calculated from your saved settings until real runs are measured.'}{' '}
                    Stage 1 skips duplicates at ~
                    {estimate.scan.toLocaleString('en-US')} tokens—saving{' '}
                    {Math.floor(100 * (1 - estimate.scan / total))}% on skipped
                    runs.
                </p>
            </div>
            {can('newsletter.manage') && (
                <button
                    type="button"
                    className="nl-button is-blue is-wide"
                    aria-disabled={simulating}
                    onClick={simulate}
                >
                    {draftTokens !== null
                        ? 'View Draft Progress'
                        : can('newsletter.create')
                        ? 'Generate draft'
                        : 'Simulate pipeline run'}{' '}
                    →
                </button>
            )}
            {settings.mode === 'auto' && (
                <p className="nl-automation-state">
                    Automation is {automation.active ? 'running' : 'off'}.{' '}
                    <button type="button" onClick={openAutomation}>
                        {automation.active ? 'Manage' : 'Start automation'}
                    </button>
                </p>
            )}
        </aside>
    );
}
