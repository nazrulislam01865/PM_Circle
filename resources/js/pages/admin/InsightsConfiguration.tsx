import { Link, router } from '@inertiajs/react';
import { useState, useCallback, type ReactNode } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { InsightsShell, InsightsCard, InsightsBadge, configSections } from '@/components/admin/insights/InsightsShell';
import { applicationUrl } from '@/lib/application-url';
import {
    M, LABEL_NAMES, ADDITIONAL_FIELDS, choiceLabel, defaultLabel,
    AUDIENCES, SOURCE_CLASSES, BLOCKS, TASK_NAMES, TAGS_SEED, REVIEW_CHECKS, TEST_FIXTURES_SEED,
    type FieldMeta, type Opt,
} from '@/components/admin/insights/configMeta';

type Settings = Record<string, unknown>;
type WorkspaceProvider = { id: number; name: string; adapter: string };
type WorkspaceModel = { id: number; code: string; name: string; adapter: string | null };
type WorkspaceCredential = { id: number; name: string; suffix: string; providerId: number };
type WorkspaceRoute = { credentialId: number | null; model: string | null; strategy: string };
type Workspace = { providers: WorkspaceProvider[]; models: WorkspaceModel[]; credentials: WorkspaceCredential[]; route: WorkspaceRoute | null };
type MasterOption = { id: number; value: string; label: string };
type InsightMasterData = Record<string, MasterOption[]>;
type Props = { settings: Settings; researchConfigured: boolean; tab?: string; workspace?: Workspace; insightMasterData?: InsightMasterData; editorialRoleOptions?: { id: number; name: string }[] };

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
    ['research.discoveryMode','research.sourceClasses','research.candidateTarget','research.publisherExploreTarget','research.maxCalls','research.dailyLimit','research.alternativePasses','research.publisherCooldown','research.originalityLookback','research.similarityThreshold','research.candidateWeights','research.failureAction','research.cacheTTL','evidence.newsDays','evidence.trendDays','evidence.researchCurrent','evidence.evergreen','evidence.opinion','evidence.background','evidence.primaryException','evidence.broadClaims','evidence.conflicts','evidence.publicTraceability','evidence.unreachable','evidence.storageRetention','research.depth','research.verification','research.discoveryPrompt','research.evidencePrompt'],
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
    if (key.startsWith('evidence.')) return 'Freshness and sufficiency';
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
function FieldWrap({ label, help, children, full, future, resetable, onReset, error }: {
    label: string; help: string; children: ReactNode; full?: boolean; future?: boolean;
    resetable?: boolean; onReset?: () => void; error?: string;
}) {
    return (
        <div className={`pm-insights-config-field${full ? ' pm-insights-field-full' : ''}${error ? ' pm-insights-field-error' : ''}`}>
            <div className="pm-insights-fieldtitle">
                <label className="pm-insights-field-label">
                    {label}
                    {future && <InsightsBadge tone="warn">Future</InsightsBadge>}
                </label>
                {resetable && onReset && (
                    <button type="button" className="pm-insights-field-reset" title="Reset to default" onClick={onReset}>Reset</button>
                )}
            </div>
            {children}
            {error && <div className="pm-insights-field-errmsg">{error}</div>}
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
function MetaField({ fieldKey, meta, value, onChange, error, masterOptions }: {
    fieldKey: string; meta: FieldMeta; value: unknown; onChange: (v: unknown) => void; error?: string; masterOptions?: MasterOption[];
}) {
    const label = LABEL_NAMES[fieldKey] ?? fieldKey;
    const choices = masterOptions ? masterOptions.map(o => o.value) : meta.options.map(choiceLabel);
    const help = meta.description ?? '';
    const isFuture = meta.future === true;
    const defVal = meta.value;
    const changed = JSON.stringify(value) !== JSON.stringify(defVal);
    const onReset = () => onChange(defVal);

    if (meta.type === 'locked') {
        return <LockedField label={label} value={String(defVal)} help={help} reason={meta.reason} />;
    }

    if (meta.type === 'action') {
        return (
            <FieldWrap label={label} help={help} error={error}>
                <button type="button" className="pm-admin-button pm-admin-button-sm">{String(defVal)}</button>
            </FieldWrap>
        );
    }

    if (meta.type === 'special' || meta.type === 'roles' || meta.type === 'reviewChecklist' || meta.type === 'taskCaps' || meta.type === 'performance' || meta.type === 'pricing') {
        return null;
    }

    if (meta.type === 'toggle') {
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} error={error}>
                <label className="pm-insights-toggle">
                    <input type="checkbox" checked={Boolean(value)} onChange={e => onChange(e.target.checked)} />
                    <span>{value ? 'Enabled' : 'Disabled'}</span>
                </label>
            </FieldWrap>
        );
    }

    if (meta.type === 'select') {
        const sv = String(value ?? '');
        const isCustom = sv !== '' && !choices.includes(sv) && choices.includes(CUSTOM);
        const showCustom = isCustom || sv === CUSTOM;
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} error={error}>
                <select value={showCustom ? CUSTOM : sv} disabled={masterOptions !== undefined && choices.length === 0} onChange={e => onChange(e.target.value)}>
                    {masterOptions !== undefined && choices.length === 0 && <option value={sv}>No active master data choices</option>}
                    {sv && !choices.includes(sv) && <option value={sv}>{sv} (inactive)</option>}
                    {choices.map(l => {
                        const o = meta.options.find(option => choiceLabel(option) === l) ?? l;
                        const desc = typeof o === 'object' ? o.desc : '';
                        const futureOpt = meta.futureOptions?.includes(l);
                        return <option key={l} value={l} title={desc}>{masterOptions?.find(option => option.value === l)?.label ?? l}{futureOpt ? ' ⟨future⟩' : ''}</option>;
                    })}
                </select>
                {masterOptions !== undefined && choices.length === 0 && <div className="help">Configure this dropdown in central master data.</div>}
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
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} full={!['media.coverMode', 'publishing.frequency'].includes(fieldKey)}>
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
        const summary = `${selected.length} selected · ${selected.slice(0, 3).map(v => masterOptions?.find(o => o.value === v)?.label ?? v).join(', ')}${selected.length > 3 ? '…' : ''}`;
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} full error={error}>
                <details className="pm-insights-multi-disclosure">
                    <summary>{summary}</summary>
                    <div className="pm-insights-choices">
                        {choices.map(l => {
                            const required = meta.requiredItems?.includes(l);
                            return <label key={l} className="pm-insights-choice">
                                <input type="checkbox" checked={selected.includes(l)} disabled={required}
                                    onChange={e => onChange(e.target.checked ? [...selected, l] : selected.filter(v => v !== l))} />
                                {masterOptions?.find(o => o.value === l)?.label ?? l}{required ? ' (required)' : ''}
                            </label>;
                        })}
                    </div>
                </details>
                {masterOptions !== undefined && choices.length === 0 && <div className="help">Configure these choices in central master data.</div>}
            </FieldWrap>
        );
    }

    if (meta.type === 'number') {
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} error={error}>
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
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} error={error}>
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
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} error={error}>
                <div className="pm-insights-dimensions-grid">
                    <label>Width (px)<input type="number" min={meta.min} max={meta.max} value={arr[0]} onChange={e => onChange([+e.target.value, arr[1]])} /></label>
                    <label>Height (px)<input type="number" min={meta.min} max={meta.max} value={arr[1]} onChange={e => onChange([arr[0], +e.target.value])} /></label>
                </div>
            </FieldWrap>
        );
    }

    if (meta.type === 'weights') {
        const labels = meta.options as string[];
        const vals = Array.isArray(value) ? value.map(Number) : (Array.isArray(defVal) ? (defVal as number[]) : labels.map(() => 0));
        const sum = vals.reduce((a: number, b: number) => a + b, 0);
        return (
            <div className="pm-insights-config-field pm-insights-field-full">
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
            />
        );
    }

    if (meta.type === 'area') {
        return (
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} full>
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
            <FieldWrap label={label} help={help} future={isFuture} resetable={changed} onReset={onReset} error={error}>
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
        <FieldWrap label={label} help={help} error={error}>
            <input value={String(value ?? '')} onChange={e => onChange(e.target.value)} />
        </FieldWrap>
    );
}

/* ── Special components ── */

function ListEditor({ label, help, items, onChange, placeholder, itemType, future }: {
    label: string; help: string; items: string[]; onChange: (v: string[]) => void;
    placeholder?: string; itemType?: string; future?: boolean;
}) {
    const [newVal, setNewVal] = useState('');
    return (
        <div className="pm-insights-config-field pm-insights-field-full">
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
            <div className="help">{help}</div>
        </div>
    );
}

function TopicTable({ topics, onUpdate, options }: { options: MasterOption[]; topics: { name: string; enabled: boolean; priority: number; description: string; aliases: string; audience: string }[]; onUpdate: (t: typeof topics) => void }) {
    const [editing, setEditing] = useState<number | null>(null);
    const [adding, setAdding] = useState(false);
    const [draft, setDraft] = useState({ name: '', description: '', aliases: '', audience: '' });

    return (
        <InsightsCard>
            <div className="pm-insights-split">
                <h3>Primary topics</h3>
                <Link className="pm-admin-button pm-admin-button-sm" href={applicationUrl('/admin/master-data?category=insight_topic')}>Add topic</Link>
            </div>
            <div className="pm-insights-tablewrap pm-insights-config-table-wrap">
                <table>
                    <thead><tr><th>Topic</th><th>Enabled</th><th>Priority</th><th>Actions</th></tr></thead>
                    <tbody>
                        {topics.map((t, i) => (
                            <tr key={i}>
                                <td><strong>{t.name}</strong></td>
                                <td><input type="checkbox" checked={t.enabled} onChange={e => { const next = [...topics]; next[i] = { ...t, enabled: e.target.checked }; onUpdate(next); }} /></td>
                                <td><select value={t.priority} onChange={e => { const next = [...topics]; next[i] = { ...t, priority: +e.target.value }; onUpdate(next); }}><option value={1}>Normal</option><option value={2}>Low</option><option value={3}>High</option></select></td>
                                <td>
                                    <button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => { setEditing(i); setDraft({ name: t.name, description: t.description, aliases: t.aliases, audience: t.audience }); }}>Edit</button>
                                    <button type="button" className="pm-admin-button pm-admin-button-sm pm-insights-icon-button" disabled={i === 0} onClick={() => { const next = [...topics]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; onUpdate(next); }}>↑</button>
                                    <button type="button" className="pm-admin-button pm-admin-button-sm pm-insights-icon-button" disabled={i === topics.length - 1} onClick={() => { const next = [...topics]; [next[i], next[i + 1]] = [next[i + 1], next[i]]; onUpdate(next); }}>↓</button>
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
                            <select value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} disabled={editing !== null}><option value="">Select from master data</option>{options.filter(o => !topics.some(t => t.name === o.value) || o.value === draft.name).map(o => <option key={o.id} value={o.value}>{o.label}</option>)}</select>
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
                            if (!options.some(o => o.value === draft.name)) return;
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
            <div className="help">Disable referenced topics rather than deleting historical classification.</div>
        </InsightsCard>
    );
}

function ArticleTypesTable({ types, onUpdate, options, families }: { options: MasterOption[]; families: MasterOption[]; types: { name: string; family: string; min: number; max: number; enabled: boolean; freshness: string }[]; onUpdate: (t: typeof types) => void }) {
    const [editing, setEditing] = useState<number | null>(null);
    const [adding, setAdding] = useState(false);
    const [newType, setNewType] = useState('');
    return (
        <InsightsCard>
            <div className="pm-insights-split"><h3>Article types & word ranges</h3><Link className="pm-admin-button pm-admin-button-sm" href={applicationUrl('/admin/master-data?category=insight_article_type')}>Add article type</Link></div>
            <div className="pm-insights-tablewrap pm-insights-config-table-wrap">
                <table>
                    <thead><tr><th>Type</th><th>Family</th><th>Minimum</th><th>Maximum</th><th>Enabled</th><th>Actions</th></tr></thead>
                    <tbody>
                        {types.map((t, i) => (
                            <tr key={i}>
                                <td>{t.name}</td>
                                <td>{t.family}</td>
                                <td><input type="number" min={100} max={1500} value={t.min} style={{ width: 80 }} onChange={e => { const next = [...types]; next[i] = { ...t, min: +e.target.value }; onUpdate(next); }} /></td>
                                <td><input type="number" min={100} max={1500} value={t.max} style={{ width: 80 }} onChange={e => { const next = [...types]; next[i] = { ...t, max: +e.target.value }; onUpdate(next); }} /></td>
                                <td><input type="checkbox" checked={t.enabled} onChange={e => { const next = [...types]; next[i] = { ...t, enabled: e.target.checked }; onUpdate(next); }} /></td>
                                <td><button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => setEditing(i)}>Edit</button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {adding && <div className="pm-insights-modal-inline"><h4>Add article type</h4><FieldWrap label="Article type" help="Select an active type from master data"><select value={newType} onChange={e => setNewType(e.target.value)}><option value="">Select from master data</option>{options.filter(o => !types.some(t => t.name === o.value)).map(o => <option key={o.id} value={o.value}>{o.label}</option>)}</select></FieldWrap><button type="button" className="pm-admin-button pm-admin-button-sm" disabled={!newType} onClick={() => { if (options.some(o => o.value === newType)) { onUpdate([...types, { name: newType, family: families[0]?.value ?? '', min: 300, max: 600, enabled: true, freshness: '' }]); setAdding(false); } }}>Add</button><button type="button" className="pm-admin-button pm-admin-button-sm" onClick={() => setAdding(false)}>Cancel</button></div>}
            {editing !== null && (
                <div className="pm-insights-modal-inline">
                    <h4>Edit article type</h4>
                    <div className="pm-insights-field-grid">
                        <FieldWrap label="Family" help="News & trends, Career & learning, or Either">
                            <select value={types[editing].family} onChange={e => { const next = [...types]; next[editing] = { ...next[editing], family: e.target.value }; onUpdate(next); }}>
                                {families.map(f => <option key={f.id} value={f.value}>{f.label}</option>)}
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

function ProviderPanel({ workspace }: { workspace: Workspace }) {
    const providers = workspace.providers;
    const credentials = workspace.credentials;

    return (
        <InsightsCard>
            <div className="pm-insights-split">
                <h3>AI provider connections</h3>
                <Link className="pm-admin-button pm-admin-button-sm" href={applicationUrl('/admin/ai/workspace/keys')}>Add connection</Link>
            </div>
            {providers.length === 0 ? (
                <div className="pm-insights-empty">No active providers configured. Add a connection in AI Workspace to enable generation.</div>
            ) : (
                <div className="pm-insights-tablewrap">
                    <table>
                        <thead><tr><th>Provider</th><th>Adapter</th><th>API key</th><th>Status</th></tr></thead>
                        <tbody>
                            {providers.map(p => {
                                const creds = credentials.filter(c => c.providerId === p.id);
                                return (
                                    <tr key={p.id}>
                                        <td><strong>{p.name}</strong></td>
                                        <td>{p.adapter}</td>
                                        <td>
                                            {creds.length > 0
                                                ? creds.map(c => <span key={c.id} style={{ display: 'inline-block', marginRight: 8 }}>{c.name} <span style={{ color: 'var(--muted, #65748b)', fontSize: 12 }}>···{c.suffix}</span></span>)
                                                : <span style={{ color: 'var(--muted, #65748b)' }}>No credentials</span>
                                            }
                                        </td>
                                        <td><InsightsBadge tone={creds.length > 0 ? 'good' : 'bad'}>{creds.length > 0 ? 'Active' : 'No key'}</InsightsBadge></td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
            <div style={{ marginTop: 'var(--s3)' }}>
                <Link className="pm-admin-button" href={applicationUrl('/admin/ai/workspace/features')}>Manage AI features →</Link>
            </div>
        </InsightsCard>
    );
}

function TaskRoutingTable({ workspace, routes, onRouteChange, onTest }: {
    workspace: Workspace;
    routes: Record<string, { providerId: string; model: string; credentialId: string; maxTokens: string; timeout: string; fallback: string; testStatus: string }>;
    onRouteChange: (r: typeof routes) => void;
    onTest: (task: string) => void;
}) {
    const providers = workspace.providers;
    const models = workspace.models;
    const credentials = workspace.credentials;

    return (
        <InsightsCard>
            <h3>Task model routing</h3>
            <div className="pm-insights-route-stack">
                        {TASK_NAMES.map(task => {
                            const r = routes[task] ?? { providerId: '', model: '', credentialId: '', maxTokens: '', timeout: '', fallback: '', testStatus: '' };
                            const patch = (fields: Record<string, string>) => onRouteChange({ ...routes, [task]: { ...r, ...fields } });
                            const selectedProvider = r.providerId ? providers.find(p => String(p.id) === r.providerId) : null;
                            const providerModels = selectedProvider ? models.filter(m => !m.adapter || m.adapter === selectedProvider.adapter) : [];
                            const providerCreds = selectedProvider ? credentials.filter(c => c.providerId === selectedProvider.id) : [];
                            const hasConfig = !!(r.providerId && r.model && r.credentialId);
                            return (
                                <details className="pm-insights-route-card" key={task} open>
                                    <summary className="pm-insights-route-heading"><strong>{task}</strong><InsightsBadge tone={r.testStatus === 'passed' ? 'good' : hasConfig ? 'warn' : 'neutral'}>{r.testStatus === 'passed' ? 'Tested' : hasConfig ? 'Test required' : 'No model selected'}</InsightsBadge></summary>
                                    <div className="pm-insights-route-grid">
                                    <label>Primary connection
                                        <select value={r.providerId} onChange={e => patch({ providerId: e.target.value, model: '', credentialId: '' })}>
                                            <option value="">— Select —</option>
                                            {providers.map(p => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
                                        </select>
                                    </label>
                                    <label>Model
                                        <select value={r.model} onChange={e => patch({ model: e.target.value })} disabled={!selectedProvider}>
                                            <option value="">— Select model —</option>
                                            {providerModels.map(m => <option key={m.id} value={m.code}>{m.name}</option>)}
                                        </select>
                                    </label>
                                    <label>Fallback connection
                                        <select value={r.credentialId} onChange={e => patch({ credentialId: e.target.value })} disabled={!selectedProvider}>
                                            <option value="">— Select —</option>
                                            {providerCreds.map(c => <option key={c.id} value={String(c.id)}>{c.name} (···{c.suffix})</option>)}
                                        </select>
                                    </label>
                                    <label>Timeout (seconds)<input type="number" min={10} max={600} value={r.timeout} placeholder="90" onChange={e => patch({ timeout: e.target.value })} /></label>
                                    <label>Maximum output tokens<input type="number" value={r.maxTokens} placeholder="4000" onChange={e => patch({ maxTokens: e.target.value })} /></label>
                                    <label>Fallback policy<select value={r.fallback} onChange={e => patch({ fallback: e.target.value })}>
                                            <option value="">None</option>
                                            {providers.filter(p => String(p.id) !== r.providerId).map(p => <option key={p.id} value={String(p.id)}>{p.name}</option>)}
                                        </select></label>
                                    </div>
                                    <div className="pm-insights-route-actions">
                                        <button
                                            type="button"
                                            className={`pm-admin-button pm-admin-button-sm${r.testStatus === 'testing' ? ' pm-admin-button-loading' : ''}`}
                                            disabled={!hasConfig || r.testStatus === 'testing'}
                                            onClick={() => onTest(task)}
                                        >
                                            {r.testStatus === 'testing' ? 'Testing…' : 'Run capability test'}
                                        </button>
                                        {r.testStatus === 'passed' && <span className="pm-insights-test-result pm-insights-test-passed">Passed</span>}
                                        {r.testStatus === 'failed' && <span className="pm-insights-test-result pm-insights-test-failed">Failed — check connection and model</span>}
                                    </div>
                                </details>
                            );
                        })}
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

function ApprovalRolesEditor({ roles, onChange, options }: { roles: Record<string, string[]>; onChange: (r: Record<string, string[]>) => void; options: { id: number; name: string }[] }) {
    return (
        <div className="pm-insights-config-field pm-insights-field-full">
            <label className="pm-insights-field-label">Approval role mapping</label>
            <div className="pm-insights-tablewrap">
                <table>
                    <thead><tr><th>Permission</th><th>Application role</th></tr></thead>
                    <tbody>
                        {Object.entries(roles).map(([role, appRoles]) => (
                            <tr key={role}>
                                <td>{role}</td>
                                <td><select value={appRoles[0] ?? ''} disabled={options.length === 0} onChange={e => onChange({ ...roles, [role]: [e.target.value] })}><option value="">{options.length ? 'Select role' : 'No roles available'}</option>{options.map(option => <option key={option.id} value={option.name}>{option.name}</option>)}</select></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="help">Draft mapping only. Live permissions continue to use the application role directory and server checks.</div>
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

function PerformanceTargets({ value, onChange }: { value?: Record<string, string>; onChange: (v: Record<string, string>) => void }) {
    const targets = [
        ['readerPage', 'Reader page p95 (ms)'], ['api', 'API p95 (ms)'],
        ['queue', 'Queue p95 (seconds)'], ['draftGeneration', 'Draft generation p95 (seconds)'],
        ['availability', 'Availability target (%)'],
    ];
    return <div className="pm-insights-config-field pm-insights-field-full">
        <label className="pm-insights-field-label">Performance benchmark targets</label>
        <div className="pm-insights-performance-grid">{targets.map(([key, label]) => <label key={key}>{label}<input type="number" min="0" value={value?.[key] ?? ''} placeholder="Unset" onChange={e => onChange({ ...value, [key]: e.target.value })} /></label>)}</div>
        <div className="help">Set reader/API latency, draft duration, queue latency and reliability targets before launch. These are targets, not measured results.</div>
        <div className="pm-insights-field-state">Production benchmark required</div>
    </div>;
}

function ActivationPanel() {
    return <InsightsCard className="pm-insights-activation-card">
        <h3>Activation readiness</h3>
        <div className="pm-insights-activation-list">{configSections.map(label => <div key={label} className="pm-insights-activation-row"><span>{label}</span><InsightsBadge tone="warn">Test required</InsightsBadge></div>)}</div>
        <div className="pm-insights-callout is-warning">Live provider capabilities, evidence verification, security, permissions, budget, retention and pilot review are production prerequisites.</div>
        <div className="pm-insights-config-action-group"><button type="button" className="pm-admin-button pm-admin-button-primary" disabled title="Production readiness tests are not recorded">Activate configuration</button><button type="button" className="pm-admin-button" disabled title="Sample data cannot be loaded into production settings">Load sample setup</button></div>
    </InsightsCard>;
}

function ConfigHistory() {
    return (
        <InsightsCard>
            <h3>Configuration version history</h3>
            <div className="pm-insights-empty">No activated revisions yet.</div>
            <div className="help">Diff, tests, effective timestamp, actor, rollback to new revision.</div>
            <div style={{ marginTop: 'var(--s3)', display: 'flex', gap: 'var(--s2)' }}>
                <button type="button" className="pm-admin-button pm-admin-button-sm">View history</button>
                <button type="button" className="pm-admin-button pm-admin-button-sm">Export JSON</button>
            </div>
        </InsightsCard>
    );
}

/* ── Save handler ── */
const BACKEND_MAP: Record<string, { backendKey: string; section: string }> = {
    // Section 1: Editorial Profile
    'profile.name': { backendKey: 'publication_name', section: 'ai' },
    'profile.mission': { backendKey: 'editorial_mission', section: 'ai' },
    'profile.extraExclusions': { backendKey: 'excluded_topics', section: 'ai' },
    'profile.tone': { backendKey: 'editorial_tone', section: 'ai' },
    'profile.geo': { backendKey: 'geographic_coverage', section: 'ai' },
    'profile.sensitive': { backendKey: 'sensitive_content_policy', section: 'ai' },
    'profile.jobCoverage': { backendKey: 'job_coverage_policy', section: 'ai' },
    'profile.recommendations': { backendKey: 'learning_recommendations', section: 'ai' },
    // Section 2: Topics & Article Types
    'topics.cooldownDays': { backendKey: 'topic_cooldown', section: 'ai' },
    'topics.tags': { backendKey: 'preferred_tags', section: 'ai' },
    'topics.rotation': { backendKey: 'topic_rotation_strategy', section: 'ai' },
    // Section 3: Research & Evidence
    'research.discoveryMode': { backendKey: 'discovery_mode', section: 'content' },
    'research.maxCalls': { backendKey: 'research_max_tool_calls', section: 'content' },
    'research.dailyLimit': { backendKey: 'research_daily_limit', section: 'content' },
    'research.similarityThreshold': { backendKey: 'similarity_threshold', section: 'ai' },
    'research.originalityLookback': { backendKey: 'history_days', section: 'ai' },
    'research.depth': { backendKey: 'research_depth', section: 'content' },
    'research.verification': { backendKey: 'verification_approach', section: 'content' },
    'evidence.newsDays': { backendKey: 'lookback_days', section: 'content' },
    'evidence.trendDays': { backendKey: 'trend_lookback_days', section: 'content' },
    'evidence.evergreen': { backendKey: 'evergreen_override', section: 'ai' },
    'evidence.opinion': { backendKey: 'opinion_policy', section: 'content' },
    // Section 4: AI Connections & Budgets
    'budget.perRun': { backendKey: 'budget_per_run', section: 'ai' },
    'budget.perDay': { backendKey: 'budget_per_day', section: 'ai' },
    'budget.perMonth': { backendKey: 'budget_per_month', section: 'ai' },
    'budget.warningPct': { backendKey: 'budget_warning_pct', section: 'ai' },
    'run.retryAttempts': { backendKey: 'retry_attempts', section: 'ai' },
    'run.retryDelay': { backendKey: 'retry_delay', section: 'ai' },
    'run.repairPasses': { backendKey: 'repair_passes', section: 'ai' },
    'run.concurrency': { backendKey: 'run_concurrency', section: 'ai' },
    // Section 5: Writing & Presentation
    'writing.readability': { backendKey: 'readability_level', section: 'ai' },
    'writing.structure': { backendKey: 'article_structure', section: 'ai' },
    'writing.style': { backendKey: 'writing_style', section: 'ai' },
    'writing.editorialInstructions': { backendKey: 'editorial_instructions', section: 'ai' },
    // Section 6: Quality & Approval
    'quality.reviewReadyScore': { backendKey: 'quality_minimum', section: 'ai' },
    'quality.makerChecker': { backendKey: 'quality_enabled', section: 'ai' },
    'quality.workflow': { backendKey: 'approval_workflow', section: 'ai' },
    'quality.factPrompt': { backendKey: 'fact_check_instructions', section: 'ai' },
    'quality.reviewPrompt': { backendKey: 'review_instructions', section: 'ai' },
    // Section 7: Images & Media
    'media.style': { backendKey: 'cover_style', section: 'ai' },
    'media.coverAspect': { backendKey: 'cover_aspect', section: 'ai' },
    'media.prompt': { backendKey: 'cover_prompt', section: 'ai' },
    'media.composition': { backendKey: 'cover_composition', section: 'ai' },
    'media.palette': { backendKey: 'cover_palette', section: 'ai' },
    // Section 8: Publishing & Access
    'publishing.enabled': { backendKey: 'automation_enabled', section: 'ai' },
    'publishing.timezone': { backendKey: 'timezone', section: 'ai' },
    'publishing.leadHours': { backendKey: 'lead_hours', section: 'ai' },
};

function backendSectionForStep(step: number): string {
    // These are the persisted CareerTrendSettings buckets. The prototype has
    // nine editorial stages, but the existing backend stores them in three
    // validated sections.
    if (step === 2) return 'content';
    if (step === 7) return 'content';
    return 'ai';
}

/* ── Section validation ── */
function validateSection(keys: string[], state: Record<string, unknown>): Record<string, string> {
    const errors: Record<string, string> = {};
    for (const key of keys) {
        const meta = M[key];
        if (!meta) continue;
        const val = state[key] ?? meta.value;
        if (meta.required) {
            if (val === null || val === undefined || val === '') {
                errors[key] = 'This field is required.';
            } else if (Array.isArray(val) && val.length === 0) {
                errors[key] = 'At least one selection is required.';
            } else if (meta.type === 'toggle' && val !== true) {
                errors[key] = 'This must be acknowledged.';
            }
        }
        if (!errors[key] && meta.requiredItems && Array.isArray(val)) {
            const missing = meta.requiredItems.filter(item => !val.includes(item));
            if (missing.length) {
                errors[key] = `Must include: ${missing.join(', ')}.`;
            }
        }
        if (!errors[key] && meta.minlength && typeof val === 'string' && val.length > 0 && val.length < meta.minlength) {
            errors[key] = `Must be at least ${meta.minlength} characters.`;
        }
    }
    return errors;
}

/* ── Section renderer ── */
function SectionContent({ sectionIndex, state, onChange, onSetState, validationErrors, showErrors, workspace, masterData, editorialRoleOptions }: {
    sectionIndex: number; state: Record<string, unknown>; onChange: (key: string, val: unknown) => void;
    onSetState: React.Dispatch<React.SetStateAction<Record<string, unknown>>>;
    validationErrors: Record<string, string>; showErrors: boolean; workspace: Workspace; masterData: InsightMasterData; editorialRoleOptions: { id: number; name: string }[];
}) {
    const keys = SECTION_FIELDS[sectionIndex] ?? [];
    const groups = SECTION_GROUPS[sectionIndex] ?? ['General'];

    const touched = showErrors;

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
                error={touched ? validationErrors[key] : undefined}
                masterOptions={['research.', 'evidence.', 'writing.', 'quality.', 'media.', 'publishing.', 'access.', 'feed.', 'notifications.', 'monitor.'].some(prefix => key.startsWith(prefix)) && ['select', 'multi'].includes(meta.type) ? masterData[key === 'media.coverAspect' ? 'editorial_image_ratio' : `insight_cfg_${key.replace(/([A-Z])/g, '_$1').replace('.', '_').toLowerCase()}`] ?? [] : undefined}
            />
        );
    };

    const fieldRow = (left: string, right?: string) => (
        <div className="pm-insights-config-row" key={`${left}:${right ?? ''}`}>
            {renderField(left)}{right ? renderField(right) : <span aria-hidden="true" />}
        </div>
    );
    const advancedFields = (keysToShow: string[], count: number) => (
        <InsightsCard className="pm-insights-config-advanced-card">
            <details>
                <summary>Advanced settings &amp; task prompts ({count})</summary>
                <div className="pm-insights-config-rows">{keysToShow.map(key => fieldRow(key))}</div>
            </details>
        </InsightsCard>
    );
    const qualityChecklist = <ReviewChecklistEditor
        items={(state['quality.reviewChecklist'] as string[]) ?? [...REVIEW_CHECKS]}
        onChange={v => onChange('quality.reviewChecklist', v)}
    />;
    const qualityRoles = <ApprovalRolesEditor
        roles={(state['quality.approvalRoles'] as Record<string, string[]>) ?? { Author: ['Author'], Editor: ['Editor'], Publisher: ['Publisher'], Administrator: ['Admin'] }}
        onChange={v => onChange('quality.approvalRoles', v)}
        options={editorialRoleOptions}
    />;

    const renderGroupFields = (group: string) => {
        return keys
            .filter(k => fieldGroup(k, sectionIndex) === group && M[k] && !['special','roles','reviewChecklist','taskCaps','performance','pricing'].includes(M[k].type))
            .map(k => renderField(k));
    };

    return (
        <>
            {/* Section 0: Fixed editorial policies */}
            {sectionIndex === 0 && (
                <InsightsCard className="pm-insights-guardrails">
                    <h3>Mandatory editorial guardrails</h3>
                    <div className="pm-insights-callout">
                        Human approval, verified claims, open independent discovery and truthful disclosures are mandatory.
                    </div>
                    <p>
                        Political and government-policy news, religious preaching, discriminatory content, harassment, unverified rumors, disguised advertising and individual vacancies remain excluded. Non-political official statistics are eligible.
                    </p>
                </InsightsCard>
            )}

            {sectionIndex === 0 && (
                <InsightsCard className="pm-insights-editorial-profile-card">
                    <h3>Editorial Profile</h3>
                    <div className="pm-insights-field-grid">
                        {renderField('profile.name')}
                        {renderField('profile.mission')}
                        {renderField('profile.audiences')}
                        {renderField('profile.geo')}{renderField('profile.language')}
                        {renderField('profile.tone')}{renderField('profile.portfolio')}
                        {renderField('profile.sensitive')}{renderField('profile.jobCoverage')}
                        {renderField('profile.recommendations')}{renderField('profile.policyAcknowledged')}
                    </div>
                    <details className="pm-insights-advanced-profile">
                        <summary>Advanced settings &amp; task prompts (2)</summary>
                        <div className="pm-insights-field-grid">{renderField('profile.balanceDays')}{renderField('profile.extraExclusions')}</div>
                    </details>
                </InsightsCard>
            )}

            {/* Section 1: Topic & Article tables */}
            {sectionIndex === 1 && (
                <>
                    <TopicTable
                        options={masterData.insight_topic ?? []}
                        topics={state._topics as { name: string; enabled: boolean; priority: number; description: string; aliases: string; audience: string }[]}
                        onUpdate={t => onChange('_topics', t)}
                    />
                    <ArticleTypesTable
                        options={masterData.insight_article_type ?? []}
                        families={masterData.insight_family ?? []}
                        types={state._types as { name: string; family: string; min: number; max: number; enabled: boolean; freshness: string }[]}
                        onUpdate={t => onChange('_types', t)}
                    />
                </>
            )}

            {/* Section 3: Providers & routing */}
            {sectionIndex === 3 && (
                <>
                    <ProviderPanel workspace={workspace} />
                    <TaskRoutingTable
                        workspace={workspace}
                        routes={(state._routes as Record<string, { providerId: string; model: string; credentialId: string; maxTokens: string; timeout: string; fallback: string; testStatus: string }>) ?? {}}
                        onRouteChange={r => onChange('_routes', r)}
                        onTest={task => {
                            const routes = (state._routes as Record<string, { providerId: string; model: string; credentialId: string; maxTokens: string; timeout: string; fallback: string; testStatus: string }>) ?? {};
                            const r = routes[task];
                            if (!r) return;
                            const provider = workspace.providers.find(p => String(p.id) === r.providerId);
                            if (!provider) return;
                            const updateRoute = (t: string, fields: Record<string, string>) => {
                                onSetState(prev => {
                                    const cur = (prev._routes as typeof routes) ?? {};
                                    const existing = cur[t];
                                    if (!existing) return prev;
                                    return { ...prev, _routes: { ...cur, [t]: { ...existing, ...fields } } };
                                });
                            };
                            updateRoute(task, { testStatus: 'testing' });
                            fetch(applicationUrl('/admin/ai/insights/connection-test'), {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(document.cookie.match(/XSRF-TOKEN=([^;]+)/)?.[1] ?? ''), Accept: 'application/json' },
                                body: JSON.stringify({ provider: provider.adapter, model: r.model }),
                            })
                                .then(res => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json(); })
                                .then(async data => {
                                    if (data.pending && data.request_id) {
                                        for (let attempt = 0; attempt < 20; attempt += 1) {
                                            await new Promise(resolve => window.setTimeout(resolve, 1500));
                                            try {
                                                const status = await fetch(applicationUrl(`/admin/ai/insights/connection-test/${data.request_id}`), { headers: { Accept: 'application/json' } });
                                                if (!status.ok) break;
                                                data = await status.json();
                                                if (!data.pending) break;
                                            } catch { break; }
                                        }
                                    }
                                    updateRoute(task, { testStatus: !data.code ? 'passed' : 'failed' });
                                })
                                .catch(() => {
                                    updateRoute(task, { testStatus: 'failed' });
                                });
                        }}
                    />
                </>
            )}

            {sectionIndex === 2 && <>
                <InsightsCard className="pm-insights-config-prototype-card">
                    <h3>Discovery controls</h3>
                    <div className="pm-insights-config-rows">
                        {fieldRow('research.discoveryMode')}
                        {fieldRow('research.sourceClasses')}
                        {fieldRow('research.candidateTarget', 'research.failureAction')}
                        {fieldRow('research.depth')}
                    </div>
                </InsightsCard>
                <InsightsCard className="pm-insights-config-prototype-card">
                    <h3>Freshness and sufficiency</h3>
                    <div className="pm-insights-config-rows">
                        {fieldRow('evidence.newsDays', 'evidence.trendDays')}
                        {fieldRow('evidence.researchCurrent', 'evidence.evergreen')}
                        {fieldRow('evidence.opinion', 'evidence.background')}
                        {fieldRow('evidence.primaryException', 'evidence.broadClaims')}
                        {fieldRow('evidence.conflicts', 'evidence.publicTraceability')}
                        {fieldRow('evidence.unreachable', 'research.verification')}
                    </div>
                </InsightsCard>
                {advancedFields(['research.publisherExploreTarget','research.maxCalls','research.dailyLimit','research.alternativePasses','research.publisherCooldown','research.originalityLookback','research.similarityThreshold','research.candidateWeights','research.cacheTTL','evidence.storageRetention','research.discoveryPrompt','research.evidencePrompt'], 12)}
            </>}

            {sectionIndex === 4 && <>
                <InsightsCard className="pm-insights-config-prototype-card">
                    <h3>Writing &amp; Presentation</h3>
                    <div className="pm-insights-config-rows">
                        {fieldRow('writing.headlineTarget', 'writing.summaryTarget')}
                        {fieldRow('writing.bodyLength', 'writing.readability')}
                        {fieldRow('writing.headings')}
                        {fieldRow('writing.blocks')}
                        {fieldRow('writing.emphasis', 'writing.tablePreference')}
                        {fieldRow('writing.quotePreference', 'writing.chartPreference')}
                        {fieldRow('writing.calloutPreference', 'writing.takeaway')}
                        {fieldRow('writing.inlineCitations', 'writing.sourceList')}
                        {fieldRow('writing.relatedLearning', 'writing.disclosure')}
                    </div>
                </InsightsCard>
                <InsightsCard className="pm-insights-config-prototype-card"><h3>Editorial presentation</h3><div className="pm-insights-config-rows">{fieldRow('writing.structure', 'writing.style')}</div></InsightsCard>
                <InsightsCard className="pm-insights-config-prototype-card"><h3>Reader presentation</h3><div className="pm-insights-config-rows">{fieldRow('writing.typography', 'writing.fontSize')}{fieldRow('writing.chartTypes')}</div></InsightsCard>
                {advancedFields(['writing.readingSpeed', 'writing.editorialInstructions'], 2)}
            </>}

            {sectionIndex === 5 && <>
                <InsightsCard className="pm-insights-config-prototype-card">
                    <h3>Quality &amp; Approval</h3>
                    <div className="pm-insights-config-rows">
                        {fieldRow('quality.gates', 'quality.independentCheck')}
                        {fieldRow('quality.manualApproval')}
                        <div className="pm-insights-config-row pm-insights-config-row-full" key="roles">{qualityRoles}</div>
                        {fieldRow('quality.makerChecker', 'quality.sensitiveHold')}
                        {fieldRow('quality.softOverride', 'quality.repairPasses')}
                        {fieldRow('quality.correctionNote')}
                        <div className="pm-insights-config-row pm-insights-config-row-full" key="checklist">{qualityChecklist}</div>
                        {fieldRow('quality.disclosurePolicy')}
                    </div>
                </InsightsCard>
                <InsightsCard className="pm-insights-config-prototype-card"><h3>Approval workflow</h3><div className="pm-insights-config-rows">{fieldRow('quality.workflow')}</div></InsightsCard>
                {advancedFields(['quality.rubric','quality.reviewReadyScore','quality.factPrompt','quality.reviewPrompt'], 4)}
            </>}

            {sectionIndex === 6 && <>
                <InsightsCard className="pm-insights-config-prototype-card">
                    <h3>Images &amp; Media</h3>
                    <div className="pm-insights-config-rows">
                        {fieldRow('media.coverMode', 'media.imageRoute')}
                        {fieldRow('media.coverAspect', 'media.deliveryDimensions')}
                        {fieldRow('media.nativeSize', 'media.style')}
                        {fieldRow('media.inlineEnabled', 'media.coverFailure')}
                        {fieldRow('media.coverTiming', 'media.captionAlt')}
                        {fieldRow('media.disclosure')}
                    </div>
                </InsightsCard>
                <InsightsCard className="pm-insights-config-prototype-card">
                    <h3>Visual direction</h3>
                    <div className="pm-insights-config-rows">
                        {fieldRow('media.composition', 'media.palette')}
                        {fieldRow('media.background', 'media.icons')}
                        {fieldRow('media.text', 'media.dataVisual')}
                        {String(state['media.text']).includes('overlay') && fieldRow('media.overlayFont')}
                    </div>
                </InsightsCard>
                {advancedFields(['media.inlineMax','media.visualHistoryDays','media.fileTypes','media.maxUploadMB','media.prompt'], 5)}
            </>}

            {sectionIndex === 7 && <>
                <InsightsCard className="pm-insights-config-prototype-card">
                    <h3>Generation and scheduling</h3>
                    <div className="pm-insights-config-rows">
                        {fieldRow('publishing.approvalMode', 'publishing.enabled')}
                        {fieldRow('publishing.frequency', 'publishing.volume')}
                        {String(state['publishing.frequency']) === 'Weekly' && fieldRow('publishing.days')}
                        {fieldRow('publishing.times')}
                        {fieldRow('publishing.timezone', 'publishing.leadHours')}
                        {fieldRow('publishing.lateApproval', 'publishing.missedSlots')}
                        {fieldRow('publishing.manual', 'publishing.autoReleaseApproved')}
                        {fieldRow('publishing.nextSlot')}
                    </div>
                </InsightsCard>
                <InsightsCard className="pm-insights-config-prototype-card">
                    <h3>Access and feed</h3>
                    <div className="pm-insights-config-rows">
                        {fieldRow('access.default')}
                        {fieldRow('access.premiumEntitlements')}
                        {fieldRow('access.previewMode', 'access.previewFields')}
                        {fieldRow('feed.ranking')}
                        {fieldRow('feed.filters')}
                        {fieldRow('feed.navigation')}
                        {fieldRow('feed.sourceLabel', 'feed.readingTime')}
                    </div>
                </InsightsCard>
                <InsightsCard className="pm-insights-config-prototype-card">
                    <h3>Reader features and notifications</h3>
                    <div className="pm-insights-config-rows">
                        {fieldRow('readers.reactions', 'readers.comments')}
                        {fieldRow('readers.saveShare', 'readers.followTopics')}
                        {fieldRow('readers.usefulness', 'readers.accuracyReports')}
                        {fieldRow('notifications.topic')}
                        {fieldRow('notifications.channels')}
                        {fieldRow('notifications.editor', 'recommendations.catalog')}
                    </div>
                </InsightsCard>
            </>}

            {sectionIndex === 8 && <>
                <ActivationPanel />
                <InsightsCard className="pm-insights-config-prototype-card">
                    <h3>Diagnostics &amp; Monitoring</h3>
                    <div className="pm-insights-config-rows">
                        {fieldRow('monitor.dashboardRange', 'monitor.costAlerts')}
                        {fieldRow('monitor.failureAlerts', 'monitor.diversityWindow')}
                        {fieldRow('monitor.auditRetention')}
                        <div className="pm-insights-config-row pm-insights-config-row-full" key="performance">
                            <PerformanceTargets value={state['monitor.performanceTargets'] as Record<string, string> | undefined} onChange={v => onChange('monitor.performanceTargets', v)} />
                        </div>
                        {fieldRow('monitor.testFixtures')}
                        <div className="pm-insights-config-row" key="diagnostic-actions">
                            <div className="pm-insights-config-field"><label>Export configuration</label><button type="button" className="pm-admin-button" disabled title="A server-backed configuration export is not available">Export configuration JSON</button><div className="help">Server-backed export is not configured.</div></div>
                            <div className="pm-insights-config-field"><label>Configuration history</label><Link className="pm-admin-button" href={applicationUrl('/admin/ai/insights?tab=history')}>View configuration history</Link><div className="help">View recorded configuration changes.</div></div>
                        </div>
                        <div className="pm-insights-config-row" key="activation-action"><div className="pm-insights-config-field"><label>Configuration activation</label><button type="button" className="pm-admin-button" disabled title="Activation requires approved readiness checks">Review and activate</button><div className="help">Activation is unavailable until production checks are recorded.</div></div></div>
                    </div>
                </InsightsCard>
                {advancedFields(['monitor.logLevel'], 1)}
            </>}

            {/* Regular fields by group */}
            {![0, 2, 4, 5, 6, 7, 8].includes(sectionIndex) && groups.map(group => {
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
                                        options={editorialRoleOptions}
                                    />
                                </>
                            )}
                        </div>
                    </InsightsCard>
                );
            })}

        </>
    );
}

/* ── Main page ── */
export default function InsightsConfiguration({ settings, researchConfigured, workspace, insightMasterData = {}, editorialRoleOptions = [] }: Props) {
    const [step, setStep] = useState(0);
    const [state, setState] = useState<Record<string, unknown>>(() => {
        const initial: Record<string, unknown> = {};
        for (const [key, meta] of Object.entries(M)) {
            if (meta.value !== null && meta.type !== 'special') {
                initial[key] = meta.value;
            }
        }
        // Hydrate from server settings using BACKEND_MAP reverse lookup
        if (settings) {
            let persisted: Record<string, unknown> = {};
            if (typeof settings.insights_state === 'string') {
                try {
                    const parsed = JSON.parse(settings.insights_state) as unknown;
                    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) persisted = parsed as Record<string, unknown>;
                } catch {
                    // Ignore an invalid snapshot and fall back to validated
                    // legacy settings/defaults below.
                }
            } else if (settings.insights_state && typeof settings.insights_state === 'object') {
                persisted = settings.insights_state as Record<string, unknown>;
            }
            const reverseMap: Record<string, { protoKey: string; meta: FieldMeta }> = {};
            for (const [protoKey, mapping] of Object.entries(BACKEND_MAP)) {
                if (!reverseMap[mapping.backendKey]) {
                    reverseMap[mapping.backendKey] = { protoKey, meta: M[protoKey] };
                }
            }
            for (const [backendKey, entry] of Object.entries(reverseMap)) {
                if (Object.prototype.hasOwnProperty.call(persisted, entry.protoKey)) continue;
                if (backendKey in settings && settings[backendKey] !== null && settings[backendKey] !== undefined) {
                    const serverVal = settings[backendKey];
                    const meta = entry.meta;
                    if (meta) {
                        if (meta.type === 'toggle') {
                            initial[entry.protoKey] = Boolean(serverVal);
                        } else if (meta.type === 'number') {
                            initial[entry.protoKey] = serverVal === '' ? '' : Number(serverVal);
                        } else if (meta.type === 'list' && typeof serverVal === 'string') {
                            initial[entry.protoKey] = serverVal ? serverVal.split(',').map((s: string) => s.trim()).filter(Boolean) : [];
                        } else {
                            initial[entry.protoKey] = serverVal;
                        }
                    }
                }
            }
            Object.assign(initial, persisted);
        }
        initial._topics = (insightMasterData.insight_topic ?? []).map((o, i) => ({ name: o.value, enabled: true, priority: i + 1, description: '', aliases: '', audience: '', ...((initial._topics as {name: string}[] | undefined)?.find(t => t.name === o.value) ?? {}) }));
        initial._types = (insightMasterData.insight_article_type ?? []).map(o => ({ name: o.value, family: (insightMasterData.insight_family ?? [])[0]?.value ?? '', min: 300, max: 600, enabled: true, freshness: '', ...((initial._types as {name: string}[] | undefined)?.find(t => t.name === o.value) ?? {}) }));
        initial._providers ??= [];
        initial._routes ??= {};
        return initial;
    });

    const onChange = useCallback((key: string, val: unknown) => {
        setState(prev => ({ ...prev, [key]: val }));
    }, []);

    const [continueTouched, setContinueTouched] = useState(false);
    const currentKeys = SECTION_FIELDS[step] ?? [];
    const currentErrors = validateSection(currentKeys, state);
    const hasCurrentErrors = Object.keys(currentErrors).length > 0;

    const [footerBusy, setFooterBusy] = useState(false);
    const [footerSaved, setFooterSaved] = useState(false);
    const [saveError, setSaveError] = useState('');
    const isLastStep = step === configSections.length - 1;

    const saveCurrentStep = useCallback((onDone?: () => void) => {
        const section = backendSectionForStep(step);
        const keys = SECTION_FIELDS[step] ?? [];
        const payload: Record<string, unknown> = { settings_section: section };
        for (const [protoKey, mapping] of Object.entries(BACKEND_MAP)) {
            if (mapping.section === section && protoKey in state) {
                if (keys.length && !keys.includes(protoKey)) continue;
                let val = state[protoKey];
                if (Array.isArray(val)) val = val.join(', ');
                payload[mapping.backendKey] = val;
            }
        }
        payload.insights_state = JSON.stringify(state);
        setFooterBusy(true); setFooterSaved(false); setSaveError('');
        router.put(applicationUrl('/admin/ai/insights'), payload as Record<string, string | number | boolean | string[] | null>, {
            preserveScroll: true,
            onSuccess: page => {
                const savedSettings = (page.props as { settings?: { insights_state?: string | Record<string, unknown> } }).settings;
                let savedState: Record<string, unknown> | undefined;
                try {
                    savedState = typeof savedSettings?.insights_state === 'string'
                        ? JSON.parse(savedSettings.insights_state) as Record<string, unknown>
                        : savedSettings?.insights_state;
                } catch {
                    savedState = undefined;
                }
                if (!savedState || keys.some(key => JSON.stringify(savedState[key]) !== JSON.stringify(state[key]))) {
                    setSaveError('The server did not return the saved configuration. Please retry.');
                    return;
                }
                setFooterSaved(true); onDone?.();
            },
            onError: errors => { setSaveError(Object.values(errors)[0] ?? 'Configuration could not be saved.'); },
            onFinish: () => setFooterBusy(false),
        });
    }, [step, state]);

    const handleContinue = useCallback(() => {
        setContinueTouched(true);
        if (hasCurrentErrors) return;
        setContinueTouched(false);
        if (isLastStep) {
            saveCurrentStep();
        } else {
            saveCurrentStep(() => setStep(s => Math.min(s + 1, configSections.length - 1)));
        }
    }, [hasCurrentErrors, isLastStep, saveCurrentStep]);

    const handleStepChange = useCallback((newStep: number) => {
        if (newStep > step) {
            setContinueTouched(true);
            if (hasCurrentErrors) return;
        }
        setContinueTouched(false);
        setStep(newStep);
    }, [step, hasCurrentErrors]);

    return (
        <AdminLayout title="Insights configuration" active="/admin/ai/insights" selectedTrendSection="setup" insightsMode>
            <InsightsShell
                active="setup"
                title={configSections[step]}
                subtitle={['Establish the product mission and editorial identity before configuring AI.', 'Separate topics from editorial intent and reduce repetition without forcing quotas.', 'Discover distinct worthwhile stories first, verify selected story second. A large list of URLs is not a diversity strategy. There must be no preset publisher-domain input or required RSS list.', 'Configure AI connections and budgets.', 'Produce news-quality reading material, not a research checklist. Define one flexible article body, not individual mandatory opening, key finding, implications or conclusion fields.', 'Keep fact validation, quality scoring and human judgment separate.', 'Configure images and media.', 'Configure publishing and access.', 'Review diagnostics and monitoring.'][step]}
                stage={step}
                onStageChange={handleStepChange}
                context={
                    <>
                        <InsightsCard title="Setup overview">
                            <p style={{ fontSize: '13px', color: 'var(--muted, #65748b)', margin: '0 0 var(--s2)' }}>Step {step + 1} of {configSections.length}</p>
                            <progress value={step + 1} max={configSections.length} style={{ width: '100%' }} />
                            {<><p style={{ fontSize: '13px', color: 'var(--muted, #65748b)', margin: 'var(--s3) 0 var(--s2)' }}>Active: Not activated</p><p style={{ fontSize: '13px', color: 'var(--muted, #65748b)', margin: 0 }}>Fields with a lock show the underlying policy or dependency. All editable fields can be reset individually.</p></>}
                        </InsightsCard>
                        <InsightsCard title="Configuration status">
                            <p>Saved stages: {typeof settings.insights_state === 'string' && settings.insights_state ? 'Draft saved' : 'None saved'}</p>
                            <p>Provider choices require a configured integration and benchmark testing.</p>
                            <Link className="pm-admin-button pm-admin-button-sm" href={applicationUrl('/admin/ai/insights?tab=history')}>View history</Link>
                        </InsightsCard>
                    </>
                }
            >
                <SectionContent
                    sectionIndex={step}
                    state={state}
                    onChange={onChange}
                    onSetState={setState}
                    validationErrors={currentErrors}
                    showErrors={continueTouched}
                    workspace={workspace ?? { providers: [], models: [], credentials: [], route: null }}
                    masterData={insightMasterData}
                    editorialRoleOptions={editorialRoleOptions}
                />

                <div className="pm-insights-config-actions">
                    <div className="pm-insights-config-action-group pm-insights-config-secondary-actions">
                        <button type="button" className="pm-admin-button" onClick={() => {
                            setState(prev => {
                                const next = { ...prev };
                                for (const key of currentKeys) if (M[key]) next[key] = M[key].value;
                                return next;
                            });
                            setContinueTouched(false);
                        }}>Restore stage defaults</button>
                        <button type="button" className="pm-admin-button" disabled title="A server-backed configuration test is not available">Run simulated test</button>
                    </div>
                    <div className="pm-insights-config-action-group pm-insights-config-primary-actions">
                        <button type="button" className="pm-admin-button" disabled={step === 0} onClick={() => { setContinueTouched(false); setStep(step - 1); }}>Back</button>
                        <button type="button" className="pm-admin-button" disabled={footerBusy} onClick={() => {
                            setContinueTouched(true);
                            if (!hasCurrentErrors) saveCurrentStep();
                        }}>{footerBusy ? 'Saving…' : 'Save draft'}</button>
                        <button type="button" className="pm-admin-button pm-admin-button-primary" disabled={footerBusy} onClick={handleContinue}>
                            {footerBusy ? 'Saving…' : isLastStep ? 'Save configuration' : 'Save & continue'}
                        </button>
                    </div>
                    <div className="pm-insights-config-status" aria-live="polite">
                        {footerSaved && <span className="pm-admin-success">Configuration saved.</span>}
                        {saveError && <span className="pm-admin-error" role="alert">{saveError}</span>}
                        {continueTouched && hasCurrentErrors && <span className="pm-admin-error" role="alert">Please fix the highlighted fields above.</span>}
                    </div>
                </div>
            </InsightsShell>
        </AdminLayout>
    );
}
