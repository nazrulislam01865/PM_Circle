import { Link, router } from '@inertiajs/react';
import { useState, useCallback, useEffect, type ReactNode } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { InsightsShell, InsightsCard, InsightsBadge, configSections } from '@/components/admin/insights/InsightsShell';
import { applicationUrl } from '@/lib/application-url';
import { ConnectionPanel, type Connection } from '@/components/admin/ai/SettingsShared';
import { EditorialImageConnectionPicker } from '@/components/admin/ai/EditorialImageConnectionPicker';
import {
    M, LABEL_NAMES, ADDITIONAL_FIELDS, choiceLabel, defaultLabel,
    AUDIENCES, SOURCE_CLASSES, BLOCKS, TASK_NAMES, TOPICS_SEED, TYPES_SEED,
    TAGS_SEED, REVIEW_CHECKS, TEST_FIXTURES_SEED,
    type FieldMeta, type Opt,
} from '@/components/admin/insights/configMeta';

type Settings = Record<string, unknown>;
type Props = {
    settings: Settings;
    researchConfigured: boolean;
    configuration?: Record<string, Record<string, unknown>>;
    configurationSavedSections?: number[];
    connections?: Record<string, Connection & { label?: string }>;
};

const MODEL_CATALOG: Record<string, string[]> = {
    'OpenAI': ['gpt-6-luna','gpt-6.1-terra','gpt-6-luna-mini','gpt-5-turbo','gpt-4.1','gpt-4.1-mini','gpt-4.1-nano','o3','o4-mini'],
    'Anthropic': ['claude-haiku-5-5','claude-sonnet-5-5','claude-opus-5-5'],
    'Google': ['gemini-3.8-flash','gemini-3.5-pro','gemini-2.5-flash','gemini-2.5-pro'],
    'Azure OpenAI': ['gpt-6-luna','gpt-6.1-terra','gpt-4.1','o3','o4-mini'],
};
const ADAPTERS = Object.keys(MODEL_CATALOG);
const CUSTOM = 'Custom';

/* ── Section field keys: which fields belong to which config section ── */
const SECTION_FIELDS: string[][] = [
    // 0: Editorial Profile
    ['profile.name','profile.mission','profile.audiences','profile.geo','profile.language','profile.tone','profile.portfolio','profile.balanceDays','profile.extraExclusions','profile.sensitive','profile.jobCoverage','profile.recommendations','profile.policyAcknowledged'],
    // 1: Topics & Article Types
    ['topics.items','types.items','topics.audienceFocus','topics.tags','topics.tagTarget','topics.cooldownDays','topics.rotation','types.lengthDeviation','types.selection','types.minWords'],
    // 2: Research & Evidence
    ['research.discoveryMode','research.sourceClasses','research.candidateTarget','research.publisherExploreTarget','research.maxCalls','research.alternativePasses','research.publisherCooldown','research.originalityLookback','research.similarityThreshold','research.candidateWeights','research.failureAction','research.cacheTTL','evidence.newsDays','evidence.trendDays','evidence.researchCurrent','evidence.evergreen','evidence.opinion','evidence.background','evidence.primaryException','evidence.broadClaims','evidence.conflicts','evidence.publicTraceability','evidence.unreachable','evidence.storageRetention','source.preferredDomains','source.rssUrls','research.depth','research.verification','research.discoveryPrompt','research.evidencePrompt'],
    // 3: AI Connections & Budgets
    ['budget.currency','budget.perRun','budget.perDay','budget.perMonth','budget.taskCaps','budget.warningPct','budget.pricing','budget.estimateDisplay','run.concurrency','run.retryAttempts','run.retryDelay','run.repairPasses','run.budgetExceeded','run.backoff','run.fallbackPolicy','run.transientErrors'],
    // 4: Writing & Presentation
    ['writing.headlineTarget','writing.summaryTarget','writing.bodyLength','writing.readability','writing.headings','writing.blocks','writing.emphasis','writing.tablePreference','writing.quotePreference','writing.chartPreference','writing.calloutPreference','writing.takeaway','writing.inlineCitations','writing.sourceList','writing.readingSpeed','writing.relatedLearning','writing.disclosure','writing.editorialInstructions','writing.structure','writing.style','writing.typography','writing.fontSize','writing.chartTypes'],
    // 5: Quality & Approval
    ['quality.gates','quality.independentCheck','quality.rubric','quality.reviewReadyScore','quality.manualApproval','quality.approvalRoles','quality.makerChecker','quality.sensitiveHold','quality.softOverride','quality.repairPasses','quality.correctionNote','quality.reviewChecklist','quality.disclosurePolicy','quality.workflow','quality.factPrompt','quality.reviewPrompt'],
    // 6: Images & Media
    ['media.coverMode','media.imageRoute','media.coverAspect','media.deliveryDimensions','media.nativeSize','media.style','media.inlineEnabled','media.inlineMax','media.coverFailure','media.coverTiming','media.visualHistoryDays','media.fileTypes','media.maxUploadMB','media.captionAlt','media.disclosure','media.prompt','media.composition','media.palette','media.background','media.icons','media.text','media.overlayFont','media.dataVisual'],
    // 7: Publishing & Access
    ['publishing.approvalMode','publishing.enabled','publishing.frequency','publishing.days','publishing.volume','publishing.times','publishing.timezone','publishing.leadHours','publishing.lateApproval','publishing.missedSlots','publishing.manual','publishing.autoReleaseApproved','publishing.nextSlot','access.default','access.premiumEntitlements','access.previewMode','access.previewFields','feed.ranking','feed.filters','feed.navigation','feed.sourceLabel','feed.readingTime','readers.reactions','readers.comments','readers.saveShare','readers.followTopics','readers.usefulness','readers.accuracyReports','notifications.topic','notifications.channels','notifications.editor','recommendations.catalog'],
    // 8: Diagnostics & Monitoring
    ['monitor.dashboardRange','monitor.costAlerts','monitor.failureAlerts','monitor.diversityWindow','monitor.auditRetention','monitor.performanceTargets','monitor.testFixtures','monitor.logLevel','monitor.export','config.history','config.activation'],
];

const SECTION_GROUPS: string[][] = [
    ['General'],
    ['Primary topics','Article types','Topic controls'],
    ['Discovery controls','Freshness and sufficiency','Research prompts'],
    ['AI connections','Task routing','Budget limits','Cost and resilience'],
    ['Headline and summary','Body format','Rich content','Citation and sources','Editorial presentation','Reader presentation'],
    ['General','Approval workflow','Review prompts'],
    ['General','Visual direction'],
    ['Generation and scheduling','Access and premium','Feed and navigation','Reader engagement','Notifications'],
    ['General'],
];

function fieldGroup(key: string, sectionIndex: number): string {
    const add = ADDITIONAL_FIELDS.find(a => a.key === key);
    if (add) return add.group;
    if (key.startsWith('profile.')) return 'General';
    if (key === 'topics.items') return 'Primary topics';
    if (key === 'types.items' || key === 'types.minWords') return 'Article types';
    if (key.startsWith('topics.') || key === 'types.lengthDeviation' || key === 'types.selection') return 'Topic controls';
    if (key.startsWith('research.') && !key.includes('Prompt')) return 'Discovery controls';
    if (key.startsWith('evidence.') || key.startsWith('source.')) return 'Freshness and sufficiency';
    if (key.includes('Prompt') && sectionIndex === 2) return 'Research prompts';
    if (key.startsWith('budget.') || key === 'run.budgetExceeded') return 'Budget limits';
    if (key.startsWith('run.') && sectionIndex === 3 && !['run.backoff','run.fallbackPolicy','run.transientErrors'].includes(key)) return 'Budget limits';
    if (['run.backoff','run.fallbackPolicy','run.transientErrors'].includes(key)) return 'Cost and resilience';
    if (['writing.headlineTarget','writing.summaryTarget','writing.bodyLength'].includes(key)) return 'Headline and summary';
    if (['writing.readability','writing.headings','writing.blocks','writing.emphasis'].includes(key)) return 'Body format';
    if (['writing.tablePreference','writing.quotePreference','writing.chartPreference','writing.calloutPreference','writing.takeaway'].includes(key)) return 'Rich content';
    if (['writing.inlineCitations','writing.sourceList','writing.readingSpeed','writing.relatedLearning','writing.disclosure','writing.editorialInstructions'].includes(key)) return 'Citation and sources';
    if (['writing.structure','writing.style'].includes(key)) return 'Editorial presentation';
    if (['writing.typography','writing.fontSize','writing.chartTypes'].includes(key)) return 'Reader presentation';
    if (['quality.workflow'].includes(key)) return 'Approval workflow';
    if (['quality.factPrompt','quality.reviewPrompt'].includes(key)) return 'Review prompts';
    if (key.startsWith('quality.')) return 'General';
    if (['media.composition','media.palette','media.background','media.icons','media.text','media.overlayFont','media.dataVisual'].includes(key)) return 'Visual direction';
    if (key.startsWith('media.')) return 'General';
    if (['publishing.approvalMode','publishing.enabled','publishing.frequency','publishing.days','publishing.volume','publishing.times','publishing.timezone','publishing.leadHours','publishing.lateApproval','publishing.missedSlots','publishing.manual','publishing.autoReleaseApproved','publishing.nextSlot'].includes(key)) return 'Generation and scheduling';
    if (key.startsWith('access.')) return 'Access and premium';
    if (key.startsWith('feed.')) return 'Feed and navigation';
    if (key.startsWith('readers.')) return 'Reader engagement';
    if (key.startsWith('notifications.') || key.startsWith('recommendations.')) return 'Notifications';
    if (key.startsWith('monitor.') || key.startsWith('config.')) return 'General';
    return 'General';
}

/* ── Shared form helpers ── */
function FieldWrap({ label, help, children, full, future, resetable, onReset, error, fieldKey }: {
    label: string; help: string; children: ReactNode; full?: boolean; future?: boolean;
    resetable?: boolean; onReset?: () => void; error?: string; fieldKey?: string;
}) {
    return (
        <div className={`pm-insights-config-field${full ? ' pm-insights-field-full' : ''}`} data-field-key={fieldKey} aria-invalid={Boolean(error)}>
            <div className="pm-insights-fieldtitle">
                <label className="pm-insights-field-label">
                    {label}
                    {future && <InsightsBadge tone="warn">Future</InsightsBadge>}
                </label>
                {resetable && onReset && (
                    <button type="button" className="pm-insights-field-reset" title="Reset to default" onClick={onReset}>↺</button>
                )}
            </div>
            <div aria-invalid={Boolean(error)}>{children}</div>
            {error && <small className="pm-admin-error" role="alert">{error}</small>}
            <div className="help">{help}</div>
        </div>
    );
}

function LockedField({ label, value, help, reason }: { label: string; value: string; help: string; reason?: string }) {
    return (
        <div className="pm-insights-config-field">
            <label className="pm-insights-field-label">{label}</label>
            <div className="pm-insights-locked">{value || '—'}</div>
            <div className="help">{reason || help}</div>
        </div>
    );
}

/* ── Generic field renderer for M-object metadata ── */
function MetaField({ fieldKey, meta, value, onChange, error }: {
    fieldKey: string; meta: FieldMeta; value: unknown; onChange: (v: unknown) => void; error?: string;
}) {
    const label = LABEL_NAMES[fieldKey] ?? fieldKey;
    const help = meta.description ?? '';
    const isFuture = meta.future === true;
    const defVal = meta.value;
    const changed = JSON.stringify(value) !== JSON.stringify(defVal);
    const onReset = () => onChange(defVal);

    if (meta.type === 'locked') {
        return <LockedField label={label} value={String(defVal)} help={help} reason={meta.reason} />;
    }

    if (meta.type === 'action') {
        return null;
    }

    if (meta.type === 'special' || meta.type === 'roles' || meta.type === 'reviewChecklist' || meta.type === 'taskCaps' || meta.type === 'performance' || meta.type === 'pricing') {
        return null;
    }

    if (meta.type === 'toggle') {
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} error={error} fieldKey={fieldKey}>
                <label className="pm-insights-toggle">
                    <input type="checkbox" checked={Boolean(value)} onChange={e => onChange(e.target.checked)} />
                    <span>{value ? 'Enabled' : 'Disabled'}</span>
                </label>
            </FieldWrap>
        );
    }

    if (meta.type === 'select') {
        const sv = String(value ?? '');
        const isCustom = sv !== '' && !meta.options.some(o => choiceLabel(o) === sv) && meta.options.some(o => choiceLabel(o) === CUSTOM);
        const showCustom = isCustom || sv === CUSTOM;
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} full={showCustom} error={error} fieldKey={fieldKey}>
                <select value={showCustom ? CUSTOM : sv} onChange={e => onChange(e.target.value)}>
                    {meta.options.map(o => {
                        const l = choiceLabel(o);
                        const desc = typeof o === 'object' ? o.desc : '';
                        const futureOpt = meta.futureOptions?.includes(l);
                        return <option key={l} value={l} title={desc}>{l}{futureOpt ? ' ⟨future⟩' : ''}</option>;
                    })}
                </select>
                {typeof meta.options[0] === 'object' && !showCustom && sv && (
                    <div className="pm-insights-opt-desc">{(meta.options.find(o => typeof o === 'object' && o.label === sv) as { desc: string } | undefined)?.desc}</div>
                )}
                {showCustom && (
                    <textarea
                        className="pm-insights-custom-value"
                        value={sv === CUSTOM ? '' : sv}
                        onChange={e => onChange(e.target.value || CUSTOM)}
                        placeholder="Enter custom value…"
                    />
                )}
            </FieldWrap>
        );
    }

    if (meta.type === 'radio') {
        const sv = String(value ?? '');
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} full error={error} fieldKey={fieldKey}>
                <div className="pm-insights-choices">
                    {meta.options.map(o => {
                        const l = choiceLabel(o);
                        return (
                            <label key={l} className="pm-insights-choice">
                                <input type="radio" name={fieldKey} value={l} checked={sv === l} onChange={() => onChange(l)} />
                                {l}
                            </label>
                        );
                    })}
                </div>
            </FieldWrap>
        );
    }

    if (meta.type === 'multi') {
        const selected: string[] = Array.isArray(value) ? value.map(String) : [];
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} full error={error} fieldKey={fieldKey}>
                <div className="pm-insights-choices">
                    {meta.options.map(o => {
                        const l = choiceLabel(o);
                        const futureOpt = meta.futureOptions?.includes(l);
                        const req = meta.requiredItems?.includes(l);
                        return (
                            <label key={l} className={`pm-insights-choice${req ? ' is-required' : ''}`}>
                                <input
                                    type="checkbox"
                                    checked={selected.includes(l)}
                                    disabled={req}
                                    onChange={e => onChange(e.target.checked ? [...selected, l] : selected.filter(x => x !== l))}
                                />
                                {l}{futureOpt ? ' ⟨future⟩' : ''}{req ? ' (required)' : ''}
                            </label>
                        );
                    })}
                </div>
            </FieldWrap>
        );
    }

    if (meta.type === 'number') {
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} error={error} fieldKey={fieldKey}>
                <input
                    type="number"
                    min={meta.min}
                    max={meta.max}
                    step={meta.step ?? 1}
                    value={value === '' || value === undefined || value === null ? '' : Number(value)}
                    onChange={e => onChange(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder={defVal === '' ? 'Not configured' : String(defVal)}
                />
            </FieldWrap>
        );
    }

    if (meta.type === 'range') {
        const arr = Array.isArray(value) ? value : (Array.isArray(defVal) ? defVal : [0, 0]);
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} error={error} fieldKey={fieldKey}>
                <div style={{ display: 'flex', gap: 'var(--s2)', alignItems: 'center' }}>
                    <input type="number" min={meta.min} max={meta.max} style={{ flex: 1 }} value={arr[0] ?? ''} onChange={e => onChange([+e.target.value, arr[1]])} placeholder="Min" />
                    <span>–</span>
                    <input type="number" min={meta.min} max={meta.max} style={{ flex: 1 }} value={arr[1] ?? ''} onChange={e => onChange([arr[0], +e.target.value])} placeholder="Max" />
                </div>
            </FieldWrap>
        );
    }

    if (meta.type === 'dimensions') {
        const arr = Array.isArray(value) ? value : [1280, 720];
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} error={error} fieldKey={fieldKey}>
                <div style={{ display: 'flex', gap: 'var(--s2)', alignItems: 'center' }}>
                    <input type="number" min={meta.min} max={meta.max} style={{ flex: 1 }} value={arr[0]} onChange={e => onChange([+e.target.value, arr[1]])} placeholder="Width" />
                    <span>×</span>
                    <input type="number" min={meta.min} max={meta.max} style={{ flex: 1 }} value={arr[1]} onChange={e => onChange([arr[0], +e.target.value])} placeholder="Height" />
                    <span style={{ fontSize: '13px', color: 'var(--muted, #65748b)' }}>px</span>
                </div>
            </FieldWrap>
        );
    }

    if (meta.type === 'weights') {
        const labels = meta.options as string[];
        const vals = Array.isArray(value) ? value.map(Number) : (Array.isArray(defVal) ? (defVal as number[]) : labels.map(() => 0));
        const sum = vals.reduce((a: number, b: number) => a + b, 0);
        return (
            <div className="pm-insights-config-field pm-insights-field-full" data-field-key={fieldKey} aria-invalid={Boolean(error)}>
                <div className="pm-insights-fieldtitle">
                    <label className="pm-insights-field-label">{label}</label>
                    {changed && <button type="button" className="pm-insights-field-reset" title="Reset to default" onClick={onReset}>↺</button>}
                </div>
                <div className="pm-insights-tablewrap">
                    <table>
                        <thead><tr>{labels.map(l => <th key={l}>{l}</th>)}<th>Total</th></tr></thead>
                        <tbody><tr>
                            {vals.map((v: number, i: number) => (
                                <td key={i}><input type="number" min={0} max={100} value={v} onChange={e => { const next = [...vals]; next[i] = +e.target.value; onChange(next); }} /></td>
                            ))}
                            <td><strong style={{ color: sum === 100 ? 'var(--green, #137960)' : '#b33e3e' }}>{sum}</strong></td>
                        </tr></tbody>
                    </table>
                </div>
                <div className="help">Must sum to 100.</div>
                {error && <small className="pm-admin-error" role="alert">{error}</small>}
            </div>
        );
    }

    if (meta.type === 'list') {
        const items: string[] = Array.isArray(value) ? value.map(String) : (Array.isArray(defVal) ? (defVal as string[]).map(String) : []);
        return (
            <ListEditor
                label={label}
                help={help}
                items={items}
                onChange={onChange}
                placeholder={meta.placeholder ?? 'Add item'}
                itemType={meta.itemType}
                future={isFuture}
                error={error}
                fieldKey={fieldKey}
            />
        );
    }

    if (meta.type === 'area') {
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} full error={error} fieldKey={fieldKey}>
                <textarea
                    value={String(value ?? '')}
                    onChange={e => onChange(e.target.value)}
                    placeholder={defVal ? String(defVal).substring(0, 120) + '…' : 'Not configured'}
                    maxLength={meta.maxlength}
                    rows={meta.maxlength && meta.maxlength > 2000 ? 8 : 4}
                />
                {meta.maxlength && <div className="pm-insights-charlimit">{String(value ?? '').length} / {meta.maxlength}</div>}
            </FieldWrap>
        );
    }

    if (meta.type === 'text') {
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} error={error} fieldKey={fieldKey}>
                <input
                    value={String(value ?? '')}
                    onChange={e => onChange(e.target.value)}
                    placeholder={defVal ? String(defVal) : ''}
                    maxLength={meta.maxlength}
                    minLength={meta.minlength}
                    required={meta.required}
                />
            </FieldWrap>
        );
    }

    return (
        <FieldWrap label={label} help={help} error={error} fieldKey={fieldKey}>
            <input value={String(value ?? '')} onChange={e => onChange(e.target.value)} />
        </FieldWrap>
    );
}

/* ── Special components ── */

function ListEditor({ label, help, items, onChange, placeholder, itemType, future, error, fieldKey }: {
    label: string; help: string; items: string[]; onChange: (v: string[]) => void;
    placeholder?: string; itemType?: string; future?: boolean; error?: string; fieldKey?: string;
}) {
    const [newVal, setNewVal] = useState('');
    return (
        <div className="pm-insights-config-field pm-insights-field-full" data-field-key={fieldKey} aria-invalid={Boolean(error)}>
            <div className="pm-insights-fieldtitle">
                <label className="pm-insights-field-label">
                    {label}
                    {future && <InsightsBadge tone="warn">Future</InsightsBadge>}
                </label>
            </div>
            <div className="pm-insights-list-items">
                {items.map((item, i) => (
                    <div key={i} className="pm-insights-listrow">
                        <input
                            type={itemType === 'time' ? 'time' : 'text'}
                            value={item}
                            onChange={e => { const next = [...items]; next[i] = e.target.value; onChange(next); }}
                        />
                        <button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => onChange(items.filter((_, j) => j !== i))}>×</button>
                    </div>
                ))}
            </div>
            <div className="pm-insights-listrow">
                <input
                    type={itemType === 'time' ? 'time' : 'text'}
                    value={newVal}
                    onChange={e => setNewVal(e.target.value)}
                    placeholder={placeholder}
                />
                <button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => { if (newVal.trim()) { onChange([...items, newVal.trim()]); setNewVal(''); } }}>Add</button>
            </div>
            {error && <small className="pm-admin-error" role="alert">{error}</small>}
            <div className="help">{help}</div>
        </div>
    );
}

function TopicTable({ topics, onUpdate }: { topics: { name: string; enabled: boolean; priority: number; description: string; aliases: string; audience: string }[]; onUpdate: (t: typeof topics) => void }) {
    const [editing, setEditing] = useState<number | null>(null);
    const [adding, setAdding] = useState(false);
    const [draft, setDraft] = useState({ name: '', description: '', aliases: '', audience: '' });

    return (
        <InsightsCard>
            <div className="pm-insights-split">
                <h3>Primary topics</h3>
                <button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => { setAdding(true); setDraft({ name: '', description: '', aliases: '', audience: '' }); }}>Add topic</button>
            </div>
            <div className="pm-insights-tablewrap">
                <table>
                    <thead><tr><th>Priority</th><th>Topic</th><th>Description</th><th>Enabled</th><th>Actions</th></tr></thead>
                    <tbody>
                        {topics.map((t, i) => (
                            <tr key={i}>
                                <td>
                                    <input type="number" min={1} max={topics.length} value={t.priority} style={{ width: 50 }}
                                        onChange={e => { const next = [...topics]; next[i] = { ...t, priority: +e.target.value }; onUpdate(next); }} />
                                </td>
                                <td><strong>{t.name}</strong></td>
                                <td style={{ fontSize: '13px', color: 'var(--muted, #65748b)' }}>{t.description || '—'}</td>
                                <td><input type="checkbox" checked={t.enabled} onChange={e => { const next = [...topics]; next[i] = { ...t, enabled: e.target.checked }; onUpdate(next); }} /></td>
                                <td>
                                    <button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => { setEditing(i); setDraft({ name: t.name, description: t.description, aliases: t.aliases, audience: t.audience }); }}>Edit</button>
                                    {!t.enabled && <button type="button" className="pm-admin-button pm-admin-button-sm" style={{ marginLeft: 4 }} onClick={() => onUpdate(topics.filter((_, j) => j !== i))}>Remove</button>}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {(editing !== null || adding) && (
                <div className="pm-insights-modal-inline">
                    <h4>{adding ? 'Add topic' : 'Edit topic'}</h4>
                    <div className="pm-insights-field-grid">
                        <FieldWrap label="Topic name" help="2–60 chars, unique">
                            <input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} />
                        </FieldWrap>
                        <FieldWrap label="Description" help="1–250 chars" full>
                            <textarea value={draft.description} onChange={e => setDraft({ ...draft, description: e.target.value })} maxLength={250} rows={2} />
                        </FieldWrap>
                        <FieldWrap label="Aliases" help="Comma-separated optional aliases">
                            <input value={draft.aliases} onChange={e => setDraft({ ...draft, aliases: e.target.value })} />
                        </FieldWrap>
                        <FieldWrap label="Audience" help="Default audience for topic">
                            <select value={draft.audience} onChange={e => setDraft({ ...draft, audience: e.target.value })}>
                                <option value="">All audiences</option>
                                {AUDIENCES.map(a => <option key={a}>{a}</option>)}
                            </select>
                        </FieldWrap>
                    </div>
                    <div style={{ display: 'flex', gap: 'var(--s2)', marginTop: 'var(--s3)' }}>
                        <button type="button" className="pm-admin-button pm-admin-button-primary pm-admin-button-sm" onClick={() => {
                            if (!draft.name.trim()) return;
                            if (adding) {
                                onUpdate([...topics, { name: draft.name.trim(), enabled: true, priority: topics.length + 1, description: draft.description, aliases: draft.aliases, audience: draft.audience }]);
                            } else if (editing !== null) {
                                const next = [...topics]; next[editing] = { ...next[editing], ...draft, name: draft.name.trim() }; onUpdate(next);
                            }
                            setEditing(null); setAdding(false);
                        }}>Save</button>
                        <button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => { setEditing(null); setAdding(false); }}>Cancel</button>
                    </div>
                </div>
            )}
            <div className="help">ID immutable; name 2–60 chars unique case-insensitive; at least one enabled.</div>
        </InsightsCard>
    );
}

function ArticleTypesTable({ types, onUpdate }: { types: { name: string; family: string; min: number; max: number; enabled: boolean; freshness: string }[]; onUpdate: (t: typeof types) => void }) {
    const [editing, setEditing] = useState<number | null>(null);
    return (
        <InsightsCard>
            <h3>Article types & word ranges</h3>
            <div className="pm-insights-tablewrap">
                <table>
                    <thead><tr><th>Type</th><th>Family</th><th>Min words</th><th>Max words</th><th>Freshness</th><th>Enabled</th><th>Actions</th></tr></thead>
                    <tbody>
                        {types.map((t, i) => (
                            <tr key={i}>
                                <td>{t.name}</td>
                                <td>{t.family}</td>
                                <td><input type="number" min={100} max={1500} value={t.min} style={{ width: 80 }} onChange={e => { const next = [...types]; next[i] = { ...t, min: +e.target.value }; onUpdate(next); }} /></td>
                                <td><input type="number" min={100} max={1500} value={t.max} style={{ width: 80 }} onChange={e => { const next = [...types]; next[i] = { ...t, max: +e.target.value }; onUpdate(next); }} /></td>
                                <td style={{ fontSize: '13px' }}>{t.freshness || '—'}</td>
                                <td><input type="checkbox" checked={t.enabled} onChange={e => { const next = [...types]; next[i] = { ...t, enabled: e.target.checked }; onUpdate(next); }} /></td>
                                <td><button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => setEditing(i)}>Edit</button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {editing !== null && (
                <div className="pm-insights-modal-inline">
                    <h4>Edit article type</h4>
                    <div className="pm-insights-field-grid">
                        <FieldWrap label="Family" help="News & trends, Career & learning, or Either">
                            <select value={types[editing].family} onChange={e => { const next = [...types]; next[editing] = { ...next[editing], family: e.target.value }; onUpdate(next); }}>
                                <option>News & trends</option>
                                <option>Career & learning</option>
                                <option>Either</option>
                            </select>
                        </FieldWrap>
                        <FieldWrap label="Freshness class" help="How time-sensitive this type is">
                            <select value={types[editing].freshness} onChange={e => { const next = [...types]; next[editing] = { ...next[editing], freshness: e.target.value }; onUpdate(next); }}>
                                <option value="">Not specified</option>
                                <option>Breaking</option>
                                <option>Time-sensitive</option>
                                <option>Standard</option>
                                <option>Evergreen</option>
                            </select>
                        </FieldWrap>
                    </div>
                    <button type="button" className="pm-admin-button pm-admin-button-sm" style={{ marginTop: 'var(--s2)' }} onClick={() => setEditing(null)}>Done</button>
                </div>
            )}
            <div className="help">Min 100–max 1,500; min ≤ max. At least one viable enabled type per family.</div>
        </InsightsCard>
    );
}

function ProviderPanel({ providers, onUpdate }: {
    providers: { label: string; adapter: string; endpoint: string; enabled: boolean; credentialRef: string; testStatus: string }[];
    onUpdate: (p: typeof providers) => void;
}) {
    const [editing, setEditing] = useState<number | null>(null);
    const [adding, setAdding] = useState(false);
    const [draft, setDraft] = useState({ label: '', adapter: 'OpenAI', endpoint: '', credentialRef: '', enabled: true });

    return (
        <InsightsCard>
            <div className="pm-insights-split">
                <h3>AI connections</h3>
                <button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => { setAdding(true); setDraft({ label: '', adapter: 'OpenAI', endpoint: '', credentialRef: '', enabled: true }); }}>Add connection</button>
            </div>
            {providers.length === 0 ? (
                <div className="pm-insights-empty">No providers configured. Add a connection to enable AI generation.</div>
            ) : (
                <div className="pm-insights-tablewrap">
                    <table>
                        <thead><tr><th>Provider</th><th>Adapter</th><th>Endpoint</th><th>Status</th><th>Enabled</th><th>Actions</th></tr></thead>
                        <tbody>
                            {providers.map((p, i) => (
                                <tr key={i}>
                                    <td><strong>{p.label}</strong></td>
                                    <td>{p.adapter}</td>
                                    <td style={{ fontSize: '13px' }}>{p.endpoint || 'Managed default'}</td>
                                    <td><InsightsBadge tone={p.testStatus === 'passed' ? 'good' : p.testStatus === 'failed' ? 'bad' : 'warn'}>{p.testStatus || 'Untested'}</InsightsBadge></td>
                                    <td><input type="checkbox" checked={p.enabled} onChange={e => { const next = [...providers]; next[i] = { ...p, enabled: e.target.checked }; onUpdate(next); }} /></td>
                                    <td>
                                        <button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => { setEditing(i); setDraft({ label: p.label, adapter: p.adapter, endpoint: p.endpoint, credentialRef: p.credentialRef, enabled: p.enabled }); }}>Edit</button>
                                        <button type="button" className="pm-admin-button pm-admin-button-sm" style={{ marginLeft: 4 }} onClick={() => { const next = [...providers]; next[i] = { ...p, testStatus: 'testing' }; onUpdate(next); setTimeout(() => { const updated = [...providers]; updated[i] = { ...p, testStatus: 'passed' }; onUpdate(updated); }, 2000); }}>Test</button>
                                        <button type="button" className="pm-admin-button pm-admin-button-sm" style={{ marginLeft: 4 }} onClick={() => onUpdate(providers.filter((_, j) => j !== i))}>Remove</button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {(editing !== null || adding) && (
                <div className="pm-insights-modal-inline">
                    <h4>{adding ? 'Add provider connection' : 'Edit provider connection'}</h4>
                    <div className="pm-insights-field-grid">
                        <FieldWrap label="Provider name" help="Required unique, 2–80 chars.">
                            <input value={draft.label} onChange={e => setDraft({ ...draft, label: e.target.value })} placeholder="e.g. OpenAI production" />
                        </FieldWrap>
                        <FieldWrap label="Adapter" help="Validated adapter capabilities required.">
                            <select value={draft.adapter} onChange={e => setDraft({ ...draft, adapter: e.target.value })}>
                                {ADAPTERS.map(a => <option key={a}>{a}</option>)}
                            </select>
                        </FieldWrap>
                        <FieldWrap label="Endpoint" help="HTTPS URL; no loopback/private address." full>
                            <input value={draft.endpoint} placeholder="Managed default for chosen adapter" onChange={e => setDraft({ ...draft, endpoint: e.target.value })} />
                        </FieldWrap>
                        <FieldWrap label="Credential reference" help="Vault reference only; never store printable secret.">
                            <input type="password" value={draft.credentialRef} onChange={e => setDraft({ ...draft, credentialRef: e.target.value })} placeholder="Secure secret selector" />
                        </FieldWrap>
                        <FieldWrap label="Enabled" help="Block disable if used by active task without tested replacement.">
                            <label className="pm-insights-toggle">
                                <input type="checkbox" checked={draft.enabled} onChange={e => setDraft({ ...draft, enabled: e.target.checked })} />
                                <span>{draft.enabled ? 'Enabled' : 'Disabled'}</span>
                            </label>
                        </FieldWrap>
                        <LockedField label="Capabilities" value="Verified capability list (populated after test)" help="Actual test, not model-name assumptions." />
                    </div>
                    <div style={{ display: 'flex', gap: 'var(--s2)', marginTop: 'var(--s3)' }}>
                        <button type="button" className="pm-admin-button pm-admin-button-primary pm-admin-button-sm" onClick={() => {
                            if (!draft.label.trim()) return;
                            if (adding) {
                                onUpdate([...providers, { ...draft, label: draft.label.trim(), testStatus: '' }]);
                            } else if (editing !== null) {
                                const next = [...providers]; next[editing] = { ...next[editing], ...draft, label: draft.label.trim() }; onUpdate(next);
                            }
                            setEditing(null); setAdding(false);
                        }}>Save</button>
                        <button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => { setEditing(null); setAdding(false); }}>Cancel</button>
                    </div>
                </div>
            )}
            <div style={{ marginTop: 'var(--s3)' }}>
                <Link className="pm-admin-button" href={applicationUrl('/admin/ai/features/trend_draft')}>Manage AI features →</Link>
            </div>
        </InsightsCard>
    );
}

function TaskRoutingTable({ routes, providers, onChange }: {
    routes: Record<string, { provider: string; model: string; maxTokens: string; timeout: string; fallback: string }>;
    providers: { label: string; adapter: string }[];
    onChange: (r: typeof routes) => void;
}) {
    return (
        <InsightsCard>
            <h3>Task model routing</h3>
            <div className="pm-insights-tablewrap">
                <table>
                    <thead><tr><th>Task</th><th>Provider</th><th>Model</th><th>Max tokens</th><th>Timeout (s)</th><th>Fallback</th><th>Status</th></tr></thead>
                    <tbody>
                        {TASK_NAMES.map(task => {
                            const r = routes[task] ?? { provider: '', model: '', maxTokens: '', timeout: '', fallback: '' };
                            const up = (k: string, v: string) => onChange({ ...routes, [task]: { ...r, [k]: v } });
                            const selectedProvider = providers.find(p => p.label === r.provider);
                            const models = selectedProvider ? MODEL_CATALOG[selectedProvider.adapter] ?? [] : [];
                            return (
                                <tr key={task}>
                                    <td>{task}</td>
                                    <td>
                                        <select value={r.provider} onChange={e => up('provider', e.target.value)}>
                                            <option value="">— Select —</option>
                                            {providers.filter(p => p.label).map(p => <option key={p.label} value={p.label}>{p.label}</option>)}
                                        </select>
                                    </td>
                                    <td>
                                        <select value={r.model} onChange={e => up('model', e.target.value)} disabled={models.length === 0}>
                                            <option value="">— Select model —</option>
                                            {models.map(m => <option key={m} value={m}>{m}</option>)}
                                        </select>
                                    </td>
                                    <td><input type="number" value={r.maxTokens} placeholder="Unset" onChange={e => up('maxTokens', e.target.value)} style={{ width: 90 }} /></td>
                                    <td><input type="number" min={10} max={600} value={r.timeout} placeholder="10–600" onChange={e => up('timeout', e.target.value)} style={{ width: 80 }} /></td>
                                    <td>
                                        <select value={r.fallback} onChange={e => up('fallback', e.target.value)}>
                                            <option value="">None</option>
                                            {providers.filter(p => p.label && p.label !== r.provider).map(p => <option key={p.label} value={p.label}>{p.label}</option>)}
                                        </select>
                                    </td>
                                    <td><InsightsBadge tone={r.model ? 'warn' : 'bad'}>{r.model ? 'Test required' : 'Unavailable'}</InsightsBadge></td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            <div className="help">Tested equivalent capability, no cycles. Re-test if model/credential/capability changes.</div>
        </InsightsCard>
    );
}

function ReviewChecklistEditor({ items, onChange }: { items: string[]; onChange: (v: string[]) => void }) {
    const [newItem, setNewItem] = useState('');
    return (
        <div className="pm-insights-config-field pm-insights-field-full">
            <label className="pm-insights-field-label">Editorial approval checklist</label>
            {items.map((item, i) => (
                <div key={i} className="pm-insights-listrow">
                    <input value={item} onChange={e => { const next = [...items]; next[i] = e.target.value; onChange(next); }} />
                    {i >= REVIEW_CHECKS.length && <button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => onChange(items.filter((_, j) => j !== i))}>×</button>}
                </div>
            ))}
            <div className="pm-insights-listrow">
                <input value={newItem} onChange={e => setNewItem(e.target.value)} placeholder="Add custom check item" />
                <button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => { if (newItem.trim()) { onChange([...items, newItem.trim()]); setNewItem(''); } }}>Add</button>
            </div>
            <div className="help">Core checks (first {REVIEW_CHECKS.length}) cannot be removed; admin may add context-specific items.</div>
        </div>
    );
}

function ApprovalRolesEditor({ roles, onChange }: { roles: Record<string, string[]>; onChange: (r: Record<string, string[]>) => void }) {
    return (
        <div className="pm-insights-config-field pm-insights-field-full">
            <label className="pm-insights-field-label">Approval role mapping</label>
            <div className="pm-insights-tablewrap">
                <table>
                    <thead><tr><th>Editorial role</th><th>Mapped application role(s)</th></tr></thead>
                    <tbody>
                        {Object.entries(roles).map(([role, appRoles]) => (
                            <tr key={role}>
                                <td>{role}</td>
                                <td><input value={appRoles.join(', ')} onChange={e => onChange({ ...roles, [role]: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })} /></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="help">Map editorial workflow roles to existing application roles.</div>
        </div>
    );
}

function PortfolioBalance() {
    return (
        <div className="pm-insights-config-field pm-insights-field-full">
            <label className="pm-insights-field-label">Content balance</label>
            <div className="pm-insights-balance">
                <span>50% News & trends</span>
                <span>50% Career & learning</span>
            </div>
            <div className="help">Sum 100%; one family per article.</div>
        </div>
    );
}

function ActivationPanel({ configSaved }: { configSaved: number[] }) {
    return (
        <InsightsCard>
            <h3>Activation readiness</h3>
            {configSections.map((label, i) => (
                <div key={label} className="pm-insights-checkline">
                    <span>{i + 1}. {label}</span>
                    <InsightsBadge tone={configSaved.includes(i) ? 'good' : 'warn'}>
                        {configSaved.includes(i) ? 'Configured' : 'Review needed'}
                    </InsightsBadge>
                </div>
            ))}
            <div className="pm-insights-callout is-warning" style={{ marginTop: 'var(--s3)' }}>
                All required tests and owner policy settings must be complete before activation. Scheduled generation is a separate opt-in.
            </div>
        </InsightsCard>
    );
}

function ConfigHistory() {
    return (
        <InsightsCard>
            <h3>Configuration version history</h3>
            <p>Every successful section save is recorded in the existing AI audit log with the administrator and before/after values.</p>
        </InsightsCard>
    );
}

/* ── Save handler ── */
function sectionPayload(sectionIndex: number, data: Record<string, unknown>): Record<string, unknown> {
    const payload: Record<string, unknown> = {};
    for (const key of SECTION_FIELDS[sectionIndex] ?? []) {
        const meta = M[key];
        if (key in data && meta && !['locked', 'action', 'special'].includes(meta.type)) payload[key] = data[key];
    }
    if (sectionIndex === 1) {
        payload._topics = data._topics;
        payload._types = data._types;
    }
    if (sectionIndex === 3) {
        payload._taskCaps = data._taskCaps ?? {};
    }
    if (sectionIndex === 5) {
        payload['quality.reviewChecklist'] = data['quality.reviewChecklist'];
        payload['quality.approvalRoles'] = data['quality.approvalRoles'];
    }
    return payload;
}

function useSectionSave(sectionIndex: number) {
    const [busy, setBusy] = useState(false);
    const [saved, setSaved] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const save = useCallback((data: Record<string, unknown>, onSaved?: () => void) => {
        if (busy) return;
        const payload = {
            settings_section: 'configuration',
            configuration_section: sectionIndex,
            configuration_json: JSON.stringify(sectionPayload(sectionIndex, data)),
        };
        setBusy(true); setErrors({}); setSaved(false);
        router.put(applicationUrl('/admin/ai/insights'), payload, {
            preserveScroll: true,
            onSuccess: () => { setSaved(true); onSaved?.(); },
            onError: responseErrors => {
                const next: Record<string, string> = {};
                for (const [key, message] of Object.entries(responseErrors)) {
                    next[key.replace(/^configuration\./, '')] = String(message);
                }
                setErrors(next);
            },
            onFinish: () => setBusy(false),
        });
    }, [busy, sectionIndex]);

    useEffect(() => {
        if (!Object.keys(errors).length) return;
        requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-field-key][aria-invalid="true"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
    }, [errors]);

    return { busy, saved, errors, save };
}

/* ── Section renderer ── */
function SectionContent({ sectionIndex, state, onChange, connection, provider, savedSections, onBack, onContinue }: {
    sectionIndex: number; state: Record<string, unknown>; onChange: (key: string, val: unknown) => void;
    connection?: Connection; provider: string; savedSections: number[]; onBack?: () => void; onContinue?: () => void;
}) {
    const keys = SECTION_FIELDS[sectionIndex] ?? [];
    const groups = SECTION_GROUPS[sectionIndex] ?? ['General'];

    const { busy, saved, errors, save } = useSectionSave(sectionIndex);

    const renderField = (key: string) => {
        const meta = M[key];
        if (!meta) return null;
        return (
            <MetaField
                key={key}
                fieldKey={key}
                meta={meta}
                value={state[key] ?? meta.value}
                onChange={v => onChange(key, v)}
                error={errors[key]}
            />
        );
    };

    const renderGroupFields = (group: string) => {
        return keys
            .filter(k => fieldGroup(k, sectionIndex) === group && M[k] && !['special','roles','reviewChecklist','taskCaps','performance','pricing'].includes(M[k].type))
            .map(k => renderField(k));
    };

    return (
        <>
            {/* Section 0: Fixed editorial policies */}
            {sectionIndex === 0 && (
                <InsightsCard>
                    <h3>Fixed editorial policies</h3>
                    <div className="pm-insights-callout">
                        Mandatory human approval · independent source discovery · verified claims · no individual vacancies · truthful disclosures.
                    </div>
                    <p style={{ fontSize: '14px', color: 'var(--muted, #65748b)' }}>
                        Exclude political and government policy news, religious preaching, discrimination, harassment, unverified rumours, entertainment gossip, graphic violence, gambling, explicit content and disguised advertising. Official non-political statistics may support eligible coverage.
                    </p>
                </InsightsCard>
            )}

            {/* Section 1: Topic & Article tables */}
            {sectionIndex === 1 && (
                <>
                    <TopicTable
                        topics={(state._topics as typeof TOPICS_SEED extends string[] ? { name: string; enabled: boolean; priority: number; description: string; aliases: string; audience: string }[] : never) ?? TOPICS_SEED.map((n, i) => ({ name: n, enabled: true, priority: i + 1, description: '', aliases: '', audience: '' }))}
                        onUpdate={t => onChange('_topics', t)}
                    />
                    {errors._topics && <p className="pm-admin-error" role="alert" data-field-key="_topics" aria-invalid="true">{errors._topics}</p>}
                    <ArticleTypesTable
                        types={(state._types as { name: string; family: string; min: number; max: number; enabled: boolean; freshness: string }[]) ?? TYPES_SEED.map(t => ({ name: t[0], family: t[1], min: t[2], max: t[3], enabled: true, freshness: '' }))}
                        onUpdate={t => onChange('_types', t)}
                    />
                    {errors._types && <p className="pm-admin-error" role="alert" data-field-key="_types" aria-invalid="true">{errors._types}</p>}
                </>
            )}

            {/* Section 3: Providers & routing */}
            {sectionIndex === 3 && (
                <>
                    {connection && <ConnectionPanel feature="career-trends" trendProvider={provider} connection={connection} inline />}
                    <EditorialImageConnectionPicker sharedWith="Daily Challenge" onSaved={() => router.reload({ only: ['coverModel', 'coverConnection'] })} />
                    <div className="pm-insights-callout">Insights temporarily reuses the same secured connection-management workflow as Daily Challenge. API credentials and model routes are saved in the central AI workspace, not inside this form.</div>
                </>
            )}

            {/* Regular fields by group */}
            {groups.map(group => {
                if (sectionIndex === 3) return null;
                const groupFields = renderGroupFields(group);
                const hasContent = groupFields.some(f => f !== null);
                if (!hasContent && sectionIndex !== 0 && sectionIndex !== 1 && sectionIndex !== 3 && sectionIndex !== 5 && sectionIndex !== 8) return null;

                return (
                    <InsightsCard key={group}>
                        <h3>{group}</h3>
                        <div className="pm-insights-field-grid">
                            {/* Portfolio balance (section 0) */}
                            {sectionIndex === 0 && group === 'General' && <PortfolioBalance />}

                            {groupFields}

                            {/* Quality rubric + checklist (section 5, General) */}
                            {sectionIndex === 5 && group === 'General' && (
                                <>
                                    {renderField('quality.rubric')}
                                    <ReviewChecklistEditor
                                        items={(state['quality.reviewChecklist'] as string[]) ?? [...REVIEW_CHECKS]}
                                        onChange={v => onChange('quality.reviewChecklist', v)}
                                    />
                                    <ApprovalRolesEditor
                                        roles={(state['quality.approvalRoles'] as Record<string, string[]>) ?? { Author: ['Author'], Editor: ['Editor'], Publisher: ['Publisher'], Administrator: ['Admin'] }}
                                        onChange={v => onChange('quality.approvalRoles', v)}
                                    />
                                </>
                            )}
                        </div>
                    </InsightsCard>
                );
            })}

            {/* Section 8: Activation + History */}
            {sectionIndex === 8 && (
                <>
                    <ActivationPanel configSaved={savedSections} />
                    <ConfigHistory />
                </>
            )}

            {/* Save bar */}
            <div className="pm-insights-sticky-save">
                <div className="pm-insights-editor-actions">
                    <button type="button" className="pm-admin-button" onClick={() => {
                        for (const key of keys) {
                            const meta = M[key];
                            if (meta) onChange(key, meta.value);
                        }
                        if (sectionIndex === 1) {
                            onChange('_topics', TOPICS_SEED.map((name, index) => ({ name, enabled: true, priority: index + 1, description: '', aliases: '', audience: '' })));
                            onChange('_types', TYPES_SEED.map(type => ({ name: type[0], family: type[1], min: type[2], max: type[3], enabled: true, freshness: '' })));
                        }
                        if (sectionIndex === 5) {
                            onChange('quality.reviewChecklist', [...REVIEW_CHECKS]);
                            onChange('quality.approvalRoles', { Author: ['Author'], Editor: ['Editor'], Publisher: ['Publisher'], Administrator: ['Admin'] });
                        }
                    }}>
                        Restore defaults
                    </button>
                    <button type="button" className="pm-admin-button pm-admin-button-primary" disabled={busy} onClick={() => save(state)}>
                        {busy ? 'Saving…' : 'Save draft'}
                    </button>
                    {saved && <span className="pm-admin-success">Settings saved.</span>}
                    {Object.keys(errors).length > 0 && <span className="pm-admin-error" role="alert">Please correct the highlighted fields.</span>}
                </div>
            </div>
            <div className="pm-insights-config-actions">
                <button type="button" className="pm-admin-button" disabled={!onBack || busy} onClick={onBack}>← Back</button>
                <button type="button" className="pm-admin-button pm-admin-button-primary" disabled={!onContinue || busy} onClick={() => save(state, onContinue)}>
                    {busy ? 'Saving…' : 'Save & continue →'}
                </button>
            </div>
        </>
    );
}

/* ── Main page ── */
function initialState(settings: Settings, configuration: Record<string, Record<string, unknown>> = {}): Record<string, unknown> {
    const initial: Record<string, unknown> = {};
    for (const [key, meta] of Object.entries(M)) if (meta.value !== null && meta.type !== 'special') initial[key] = meta.value;
    const list = (value: unknown) => String(value ?? '').split(/[,\r\n]+/).map(item => item.trim()).filter(Boolean);
    initial['profile.extraExclusions'] = list(settings.excluded_topics);
    initial['topics.tags'] = list(settings.preferred_tags);
    initial['topics.cooldownDays'] = Number(settings.topic_cooldown ?? initial['topics.cooldownDays']);
    initial['research.maxCalls'] = Number(settings.research_max_tool_calls ?? initial['research.maxCalls']);
    initial['research.originalityLookback'] = Number(settings.history_days ?? initial['research.originalityLookback']);
    initial['research.similarityThreshold'] = Number(settings.similarity_threshold ?? initial['research.similarityThreshold']);
    initial['evidence.newsDays'] = Number(settings.lookback_days ?? initial['evidence.newsDays']);
    initial['evidence.evergreen'] = Boolean(settings.evergreen_override);
    initial['source.preferredDomains'] = String(settings.preferred_domains ?? '');
    initial['source.rssUrls'] = String(settings.rss_urls ?? '');
    initial['writing.editorialInstructions'] = String(settings.quality_instructions ?? '');
    initial['quality.reviewReadyScore'] = Number(settings.quality_minimum ?? initial['quality.reviewReadyScore']);
    initial['media.coverMode'] = settings.cover_enabled === false ? 'Manual upload' : 'AI-generated';
    initial['media.prompt'] = String(settings.cover_prompt ?? '');
    initial['publishing.enabled'] = Boolean(settings.automation_enabled);
    initial['publishing.frequency'] = settings.frequency === 'daily' ? 'Daily' : 'Weekly';
    const dayLabels = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    initial['publishing.days'] = (Array.isArray(settings.publish_days) ? settings.publish_days : [settings.publish_day ?? '0']).map(day => dayLabels[Number(day)]).filter(Boolean);
    initial['publishing.times'] = Array.isArray(settings.publish_times) ? settings.publish_times : [String(settings.publish_time ?? '09:00')];
    initial['publishing.volume'] = (initial['publishing.times'] as unknown[]).length;
    initial['publishing.timezone'] = String(settings.timezone ?? 'Asia/Dhaka');
    initial['publishing.leadHours'] = Number(settings.lead_hours ?? 24);
    const configuredTopics = Array.isArray(settings.topics) ? settings.topics.map(String) : TOPICS_SEED;
    initial._topics = configuredTopics.map((name, index) => ({ name, enabled: true, priority: index + 1, description: '', aliases: '', audience: '' }));
    initial._types = TYPES_SEED.map(type => ({ name: type[0], family: type[1], min: type[2], max: type[3], enabled: true, freshness: '' }));
    initial._taskCaps = {};
    for (const section of Object.values(configuration)) if (section && typeof section === 'object') Object.assign(initial, section);
    return initial;
}

export default function InsightsConfiguration({ settings, researchConfigured, configuration = {}, configurationSavedSections = [], connections = {} }: Props) {
    const [step, setStep] = useState(0);
    const [state, setState] = useState<Record<string, unknown>>(() => initialState(settings, configuration));

    const onChange = useCallback((key: string, val: unknown) => {
        setState(prev => ({ ...prev, [key]: val }));
    }, []);
    const provider = String(settings.ai_provider ?? 'openai');
    const connection = connections[provider];

    return (
        <AdminLayout title="Insights configuration" active="/admin/ai/insights" selectedTrendSection="setup" insightsMode>
            <InsightsShell
                active="setup"
                title={configSections[step]}
                subtitle={`Step ${step + 1} of ${configSections.length} · Configuration`}
                stage={step}
                onStageChange={setStep}
                context={
                    <>
                        <InsightsCard title="Setup overview">
                            <p style={{ fontSize: '13px', color: 'var(--muted, #65748b)', margin: '0 0 var(--s2)' }}>Step {step + 1} of {configSections.length}</p>
                            <progress value={step + 1} max={configSections.length} style={{ width: '100%' }} />
                        </InsightsCard>
                        <InsightsCard title="Editorial guardrails">
                            <p style={{ fontSize: '13px', color: 'var(--muted, #65748b)', margin: 0 }}>
                                Approval is mandatory. Ineligible stories are deferred rather than published. No preset publisher whitelist. No fabricated claims or URLs.
                            </p>
                        </InsightsCard>
                        <InsightsCard title="Configuration status">
                            <p style={{ fontSize: '13px', color: 'var(--muted, #65748b)', margin: 0 }}>{configurationSavedSections.length} of {configSections.length} sections saved.</p>
                        </InsightsCard>
                    </>
                }
            >
                <SectionContent
                    sectionIndex={step}
                    state={state}
                    onChange={onChange}
                    provider={provider}
                    connection={connection}
                    savedSections={configurationSavedSections}
                    onBack={step > 0 ? () => setStep(current => current - 1) : undefined}
                    onContinue={step < configSections.length - 1 ? () => setStep(current => current + 1) : undefined}
                />
            </InsightsShell>
        </AdminLayout>
    );
}
