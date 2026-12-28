import {
    AddItem,
    ChipGroup,
    ChoiceCards,
    NumberInput,
    Panel,
    Range,
    SelectField,
    Switch,
} from './controls';
import type { StepProps } from './ModeStep';
import type { Estimate } from './types';

const ranges: Record<string, string> = {
    '350-500': 'Short Brief (350–500w)',
    '600-850': 'Standard editorial (600–850w)',
    '900-1200': 'Long Read (900–1200w)',
};

export function TopicsStep({
    settings,
    update,
}: StepProps) {
    return (
        <>
            <div className="nl-step-heading">
                <h2>2. Topics, audience &amp; freshness</h2>
                <p>
                    Define your editorial beats, target readers, and
                    anti-boredom rotation rules.
                </p>
            </div>
            <section>
                <h3 className="nl-overline">
                    Core topics (click to toggle or add)
                </h3>
                <ChipGroup
                    label="Core topics"
                    items={settings.topics}
                    tone="navy"
                    onChange={(next) => update({ topics: next })}
                />
                <AddItem
                    label="New topics, separated by commas"
                    placeholder="Add topics, separated by commas..."
                    action="+ Add"
                    items={settings.topics}
                    onAdd={(next) => update({ topics: next })}
                />
            </section>
            <section>
                <h3 className="nl-overline">Target audience</h3>
                <ChipGroup
                    label="Target audience"
                    items={settings.audiences}
                    tone="blue"
                    onChange={(next) => update({ audiences: next })}
                />
                <AddItem
                    label="New audiences, separated by commas"
                    placeholder="Add audiences, separated by commas..."
                    action="+ Add"
                    items={settings.audiences}
                    onAdd={(next) => update({ audiences: next })}
                />
            </section>
            <section>
                <h3 className="nl-overline">Focus regions</h3>
                <ChipGroup
                    label="Focus regions"
                    items={settings.regions}
                    tone="navy"
                    onChange={(next) => update({ regions: next })}
                />
                <AddItem
                    label="New regions, separated by commas"
                    placeholder="Add regions, separated by commas..."
                    action="+ Add"
                    items={settings.regions}
                    onAdd={(next) => update({ regions: next })}
                />
            </section>
            <Panel>
                <div className="nl-row">
                    <div>
                        <h3>Smart topic rotation (round-robin)</h3>
                        <p>
                            Avoids publishing the same category on consecutive
                            days.
                        </p>
                    </div>
                    <Switch
                        label="Smart topic rotation"
                        checked={settings.rotation}
                        onChange={(rotation) => update({ rotation })}
                    />
                </div>
                <hr />
                <div className="nl-columns">
                    <div>
                        <h4 className="nl-overline">News freshness window</h4>
                        <div
                            className="nl-chips"
                            role="group"
                            aria-label="News freshness window"
                        >
                            {(
                                [
                                    [24, 'Last 24 Hours'],
                                    [72, 'Last 72 Hours'],
                                    [168, 'Last 7 Days'],
                                ] as const
                            ).map(([hours, label]) => (
                                <button
                                    key={hours}
                                    type="button"
                                    aria-pressed={
                                        settings.freshness_hours === hours
                                    }
                                    className={`nl-chip is-blue${settings.freshness_hours === hours ? ' is-on' : ''}`}
                                    onClick={() =>
                                        update({ freshness_hours: hours })
                                    }
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>
                    <SelectField
                        label="Source diversity cap"
                        overline
                        value={String(settings.domain_cap)}
                        options={[1, 2, 3, 4, 5].map((count) => ({
                            value: String(count),
                            label: `Max ${count} ${count === 1 ? 'article' : 'articles'} per source domain / week`,
                        }))}
                        onChange={(value) =>
                            update({ domain_cap: Number(value) })
                        }
                    />
                </div>
            </Panel>
        </>
    );
}

export function DedupeStep({
    settings,
    update,
}: StepProps) {
    return (
        <>
            <div className="nl-step-heading">
                <h2>3. Deduplication, safety &amp; zero-failure fallbacks</h2>
                <p>
                    Prevent repeated topics for 30+ days and guarantee a 0%
                    pipeline crash rate.
                </p>
            </div>
            <Panel>
                <div className="nl-row">
                    <div>
                        <h3>Topic cooldown &amp; 3-layer deduplication</h3>
                        <p>
                            Never repeat the same topic or sub-topic within{' '}
                            {settings.cooldown_days} days.
                        </p>
                    </div>
                    <span className="nl-value nl-mono">
                        {settings.cooldown_days} Days
                    </span>
                </div>
                <Range
                    label="Topic cooldown"
                    unit=" days"
                    min={7}
                    max={60}
                    value={settings.cooldown_days}
                    onChange={(cooldown_days) => update({ cooldown_days })}
                />
                <div className="nl-layers">
                    <div>
                        <small className="nl-mono is-green">
                            Layer 1 • 0 tokens
                        </small>
                        <strong>Hard URL &amp; keyword</strong>
                        <p>
                            Instant DB check blocks identical URLs &amp; entity
                            slugs.
                        </p>
                    </div>
                    <div>
                        <span className="nl-row is-tight">
                            <small className="nl-mono is-blue">
                                Layer 2 • Semantic
                            </small>
                            <b className="nl-mono">{settings.similarity}%</b>
                        </span>
                        <strong>Similarity filter</strong>
                        <Range
                            label="Similarity filter"
                            unit="%"
                            min={60}
                            max={90}
                            value={settings.similarity}
                            onChange={(similarity) => update({ similarity })}
                        />
                    </div>
                    <div>
                        <small className="nl-mono">Layer 3 • Exception</small>
                        <strong>Breaking update</strong>
                        <span className="nl-row is-tight">
                            <p>Allow major news</p>
                            <Switch
                                small
                                label="Allow major news"
                                checked={settings.breaking}
                                onChange={(breaking) => update({ breaking })}
                            />
                        </span>
                    </div>
                </div>
            </Panel>
            <Panel>
                <div>
                    <h3>Lightweight content safety exclusions</h3>
                    <p>
                        Soft exclusion filter — skips unsafe sources silently
                        without crashing the pipeline.
                    </p>
                </div>
                <ChipGroup
                    label="Excluded categories"
                    items={settings.exclusions}
                    tone="red"
                    minimum={0}
                    onChange={(next) => update({ exclusions: next })}
                />
                <AddItem
                    label="New exclusions, separated by commas"
                    placeholder="Add exclusions, separated by commas..."
                    action="+ Exclude"
                    items={settings.exclusions}
                    onAdd={(next) => update({ exclusions: next })}
                />
            </Panel>
            <Panel>
                <h3>Zero-failure fallbacks (0% crash guarantee)</h3>
                <div>
                    <h4 className="nl-overline">
                        If no fresh news passes cooldown:
                    </h4>
                    <ChoiceCards
                        label="When no fresh news passes"
                        value={settings.fallback}
                        onChange={(fallback) => update({ fallback })}
                        options={[
                            {
                                value: 'evergreen',
                                title: 'Generate evergreen guide',
                                detail: 'Recommended • Never misses schedule',
                            },
                            {
                                value: 'skip',
                                title: 'Skip schedule & log',
                                detail: 'Graceful skip with audit entry',
                            },
                            {
                                value: 'notify',
                                title: 'Notify admin only',
                                detail: 'Holds slot & sends alert',
                            },
                        ]}
                    />
                </div>
                <div className="nl-box">
                    <div className="nl-row is-tight">
                        <h4>Auto-publish confidence gate</h4>
                        <b className="nl-mono is-blue">
                            {settings.confidence}%
                        </b>
                    </div>
                    <Range
                        label="Confidence gate"
                        unit="%"
                        min={50}
                        max={100}
                        value={settings.confidence}
                        onChange={(confidence) => update({ confidence })}
                    />
                    <p>
                        If AI relevance/quality score is below this threshold,
                        hold in Review Queue &amp; notify admin instead of
                        failing or publishing.
                    </p>
                </div>
            </Panel>
        </>
    );
}

export function QualityStep({
    settings,
    update,
    estimate,
    wordRanges,
}: StepProps & { estimate: Estimate; wordRanges: string[] }) {
    return (
        <>
            <div className="nl-step-heading">
                <h2>4. Editorial quality, visuals &amp; token optimizer</h2>
                <p>
                    Keep CNN/BBC presentation crisp while capping token spend
                    and image timeouts.
                </p>
            </div>
            <Panel>
                <h3 className="nl-overline">Layout &amp; SEO hygiene</h3>
                <div className="nl-columns">
                    <SelectField
                        label="Target word range"
                        value={settings.word_range}
                        options={wordRanges.map((value) => ({
                            value,
                            label: ranges[value] ?? value,
                        }))}
                        onChange={(word_range) => update({ word_range })}
                    />
                    <NumberInput
                        label="Max headline length (chars)"
                        min={40}
                        max={120}
                        value={settings.headline_max}
                        onChange={(headline_max) => update({ headline_max })}
                    />
                </div>
                <div className="nl-columns">
                    <div className="nl-box nl-row">
                        <h4>Auto-generate SEO slug &amp; meta</h4>
                        <Switch
                            small
                            label="Auto-generate SEO slug and meta"
                            checked={settings.auto_seo}
                            onChange={(auto_seo) => update({ auto_seo })}
                        />
                    </div>
                    <div className="nl-box nl-row">
                        <h4>Verified live URLs only</h4>
                        <Switch
                            small
                            label="Verified live URLs only"
                            checked={settings.verified_urls}
                            onChange={(verified_urls) =>
                                update({ verified_urls })
                            }
                        />
                    </div>
                </div>
                <div className="nl-box nl-row">
                    <div>
                        <h4>AI-arranged details page</h4>
                        <p>
                            The AI chooses which optional editorial blocks appear and
                            their order for each story. Off uses the standard layout.
                        </p>
                    </div>
                    <Switch
                        small
                        label="AI-arranged details page"
                        checked={settings.ai_layout}
                        onChange={(ai_layout) => update({ ai_layout })}
                    />
                </div>
            </Panel>
            <Panel>
                <div>
                    <h3>Article enrichment</h3>
                    <p>
                        What every generated article carries. Missing items
                        are sent back to the AI for a rewrite before review.
                    </p>
                </div>
                <div className="nl-columns">
                    <div className="nl-box nl-row">
                        <div>
                            <h4>Topic tags</h4>
                            <p>Three to six tags, shown on the article and Newsroom cards.</p>
                        </div>
                        <Switch
                            small
                            label="Topic tags"
                            checked={settings.tags}
                            onChange={(tags) => update({ tags })}
                        />
                    </div>
                    <div className="nl-box nl-row">
                        <div>
                            <h4>References</h4>
                            <p>Recognised standards, listed at the end of every article.</p>
                        </div>
                        <Switch
                            small
                            label="References"
                            checked={settings.references}
                            onChange={(references) => update({ references })}
                        />
                    </div>
                </div>
                <ChoiceCards
                    label="Tables, charts and statistics"
                    value={settings.visuals}
                    onChange={(visuals) => update({ visuals })}
                    options={[
                        {
                            value: 'always',
                            title: 'Always include a visual (recommended)',
                            detail: 'AI chooses helpful tables, graphs or diagrams. Qualitative roadmap fallback if no visual is returned',
                        },
                        {
                            value: 'when_data',
                            title: 'Only with real figures',
                            detail: 'Use a visual only when it shows figures supported by the source',
                        },
                        {
                            value: 'off',
                            title: 'Off',
                            detail: 'No tables, diagrams or statistical highlights',
                        },
                    ]}
                />
                <p className="nl-note">
                    The story sets the structure. Comparisons, trends, shares and
                    relationships can use different visuals; numerical claims
                    need supporting source figures. Evergreen stories use meaningful qualitative visuals rather than invented numbers.
                </p>
            </Panel>
            <Panel>
                <div className="nl-row">
                    <div>
                        <h3>AI hero image &amp; visual fallback</h3>
                        <p>
                            16:9 editorial artwork • Enforces: No embedded text,
                            no watermarks, no brand logos.
                        </p>
                    </div>
                    <Switch
                        label="AI hero image"
                        checked={settings.hero}
                        onChange={(hero) => update({ hero })}
                    />
                </div>
                <ChoiceCards
                    label="Hero image style"
                    value={settings.hero_style}
                    disabled={!settings.hero}
                    onChange={(hero_style) => update({ hero_style })}
                    options={[
                        {
                            value: 'varied',
                            title: 'Varied (recommended)',
                            detail: 'Rotates the styles below so covers differ',
                        },
                        {
                            value: 'monochrome',
                            title: 'Editorial monochrome + cyan',
                            detail: 'Executive BBC/CNN mood',
                        },
                        {
                            value: 'minimal',
                            title: 'Minimal architectural',
                            detail: 'Clean geometric structure',
                        },
                        {
                            value: 'abstract',
                            title: 'Abstract systems & data',
                            detail: 'Modern tech telemetry',
                        },
                    ]}
                />
                <div className="nl-box nl-row">
                    <h4>
                        Auto fallback cover on API timeout (never halts publish)
                    </h4>
                    <Switch
                        small
                        label="Auto fallback cover"
                        disabled={!settings.hero}
                        checked={settings.cover_fallback}
                        onChange={(cover_fallback) =>
                            update({ cover_fallback })
                        }
                    />
                </div>
            </Panel>
            <Panel>
                <h3 className="nl-overline">
                    Low-token 2-stage pipeline &amp; circuit breaker
                </h3>
                <div className="nl-columns">
                    <div className="nl-box">
                        <div className="nl-row is-tight nl-mono">
                            <b className="is-blue">Stage 1: cheap scan</b>
                            <span>
                                ~{estimate.scan.toLocaleString('en-US')} tokens
                            </span>
                        </div>
                        <p>
                            Lightweight model scans headlines + 2-line snippets
                            and filters duplicates BEFORE writing.
                        </p>
                    </div>
                    <div className="nl-box">
                        <div className="nl-row is-tight nl-mono">
                            <b>Stage 2: single-pass write</b>
                            <span>
                                ~{estimate.write.toLocaleString('en-US')} tokens
                            </span>
                        </div>
                        <p>
                            Writes full editorial + Key takeaways + SEO JSON in
                            one structured call.
                        </p>
                    </div>
                </div>
                <div className="nl-columns">
                    <SelectField
                        label="Max retries (circuit breaker)"
                        mono
                        value={String(settings.max_retries)}
                        options={[0, 1, 2, 3].map((count) => ({
                            value: String(count),
                            label: `${count === 0 ? 'No retries' : count === 1 ? '1 retry' : `${count} retries`}${count === 2 ? ' (Recommended)' : ''}`,
                        }))}
                        onChange={(value) =>
                            update({ max_retries: Number(value) })
                        }
                    />
                    <NumberInput
                        label="Monthly cost cap (auto-pause)"
                        prefix="$"
                        min={1}
                        max={500}
                        step={0.01}
                        value={settings.monthly_cap}
                        onChange={(monthly_cap) => update({ monthly_cap })}
                    />
                </div>
            </Panel>
        </>
    );
}
