import { useStudioActions } from './NewsletterStudio';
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
    const { automation: openAutomation, draftTokens } = useStudioActions();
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
            aria-label="Cost this month"
        >
            <div className="nl-summary-title">
                <h2>Cost this month</h2>
            </div>
            <div className="nl-spend">
                <p>
                    <strong className="nl-mono">{money(estimate.spent)}</strong>{' '}
                    of ${settings.monthly_cap} limit
                </p>
                <div
                    className="nl-bar"
                    role="img"
                    aria-label={`${used.toFixed(1)}% of the monthly limit is spent`}
                >
                    <span
                        style={{
                            width: `${used > 0 ? Math.max(1.5, used) : 0}%`,
                        }}
                    />
                </div>
            </div>
            <dl>
                <div>
                    <dt>About per article</dt>
                    <dd className="nl-mono">
                        {each === null
                            ? 'Price not set'
                            : `~${money(each)}${imagesUnknown ? ' + image' : ''}`}
                    </dd>
                </div>
                <div>
                    <dt>About per month</dt>
                    <dd
                        className="nl-mono"
                        title={
                            settings.mode === 'manual'
                                ? `${articles} articles started by hand in the last 30 days`
                                : `About ${Math.round(articles)} planned articles a month`
                        }
                    >
                        {costText}
                    </dd>
                </div>
            </dl>
            <details className="nl-more">
                <summary>All figures</summary>
                <dl>
                    <div>
                        <dt>Recent runs finished</dt>
                        <dd>
                            {estimate.runs
                                ? `${estimate.runs - estimate.failed} of ${estimate.runs}`
                                : 'None yet'}
                        </dd>
                    </div>
                    <div>
                        <dt>Mode</dt>
                        <dd>
                            {settings.mode === 'auto'
                                ? 'Automatic'
                                : 'You start each article'}
                        </dd>
                    </div>
                    <div>
                        <dt>Active topics</dt>
                        <dd>
                            {topics} {topics === 1 ? 'topic' : 'topics'}
                            {settings.rotation ? ' (taking turns)' : ''}
                        </dd>
                    </div>
                    <div>
                        <dt>Topic not repeated for</dt>
                        <dd className="is-blue">
                            {settings.cooldown_days} days
                        </dd>
                    </div>
                    <div>
                        <dt>Safety checks on</dt>
                        <dd
                            className="is-green"
                            title={protections.join(', ')}
                        >
                            {protections.length}
                        </dd>
                    </div>
                    <div>
                        <dt>Monthly limit</dt>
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
                            {draftTokens === null ? 'Last article' : 'Writing now'}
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
                <p>
                    {estimate.measured
                        ? 'Measured from recent articles.'
                        : estimate.writeMeasured
                          ? 'Writing is measured from recent articles. Finding news is calculated until one runs.'
                          : 'Calculated from your settings until real articles are measured.'}{' '}
                    An article uses about {total.toLocaleString('en-US')} tokens.
                    A repeated story is skipped after about{' '}
                    {estimate.scan.toLocaleString('en-US')}, which saves{' '}
                    {Math.floor(100 * (1 - estimate.scan / total))}%.
                </p>
            </details>
            {settings.mode === 'auto' && (
                <p className="nl-automation-state">
                    Automatic publishing is {automation.active ? 'on' : 'off'}.{' '}
                    <button type="button" onClick={openAutomation}>
                        {automation.active ? 'Manage' : 'Turn it on'}
                    </button>
                </p>
            )}
        </aside>
    );
}
