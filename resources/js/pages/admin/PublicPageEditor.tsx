import { applicationUrl } from '@/lib/application-url';
import { AdminTabLabel } from '@/components/admin/AdminTabLabel';
import { Link, useForm, usePage } from '@inertiajs/react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { useState } from 'react';
import { ContentField, HomepageImageUploader, RepeatableItems, type EditorField } from '@/components/admin/HomepageFields';

type Page = string;
type Props = { comparisonPlans?: {code:string;name:string}[]; page: Page; section: string; content: Record<string, string | null | boolean | Record<string, string | null | string[]>[]>; version: number; registeredPage?: {title:string;href:string} | null; sectionKeys?: string[]; imageSections?: string[]; mediaFields?: string[] };
const sections: Record<Page, string[][]> = {
    'explore-ai': [['banner', 'Hero banner'], ['stats', 'Statistics'], ['features', 'AI features'], ['cta', 'Call to action'], ['notes', 'Disclaimer & back to top']],
    'ai-resume-assistant': [['banner', 'Page banner'], ['experience', 'Experience & studies'], ['steps', 'How it works'], ['examples', 'Review examples'], ['cta', 'Call to action']],
    about: [['banner', 'Page banner'], ['intro', 'Introduction'], ['features', 'Feature cards'], ['company', 'Company information']],
    trends: [['banner', 'Page banner'], ['listing', 'Report listing'], ['detail', 'Report detail']],
    'compare-plans': [['growth-banner', 'Plans introduction'], ['growth-tiers', 'Plan cards'], ['growth-comparison', 'Compact comparison'], ['growth-links', 'Plan links'], ['banner', 'Detailed comparison banner'], ['comparison', 'Comparison headers'], ['community', 'Community & profile'], ['learning', 'Courses & learning'], ['exams', 'Exam practice & challenges'], ['career', 'Career & events'], ['ai-support', 'AI tokens & support'], ['actions', 'Plan buttons'], ['notes', 'Supporting notes'], ['profile-import', 'Profile import & dialog']],
    'refund-policy': [['banner', 'Page banner'], ['navigation', 'Contents navigation'], ['monthly-plan-payments', 'Monthly plan payments'], ['cancel-your-plan', 'Cancellation'], ['payment-and-access-issues', 'Payment & access issues'], ['consumer-rights', 'Consumer rights']],
};
const pageInfo: Record<Page, {title: string; href: string}> = {
    'explore-ai': {title: 'Explore AI control', href: '/explore-ai'},
    'ai-resume-assistant': {title: 'AI Resume Assistant control', href: '/ai-resume-assistant'},
    about: {title: 'About Us control', href: '/about'}, trends: {title: 'Insights page control', href: '/insights'},
    'compare-plans': {title: 'Compare Plans control', href: '/pricing'}, 'refund-policy': {title: 'Refund Policy control', href: '/refund-policy'},
};
const labels: Record<string, string> = { title: 'Heading', description: 'Description', enabled: 'Show section', linkLabel: 'Link label', href: 'Link destination', searchLabel: 'Search label', searchPlaceholder: 'Search placeholder', topicLabel: 'Topic label', allTopics: 'All topics label', searchAction: 'Search button', clearAction: 'Clear filters button', sourceTitle: 'Source section heading', sampleNoticeTitle: 'Sample disclaimer heading', sampleNoticeText: 'Sample disclaimer text', emptyText: 'Empty results message', noticeTitle: 'Disclaimer heading', noticeText: 'Disclaimer text', relatedTitle: 'Related reports heading', allReportsLabel: 'All reports link', relatedEnabled: 'Show related reports', commentsEnabled: 'Show comments', saveEnabled: 'Show save report button', shareEnabled: 'Show share button', currentLabel: 'Breadcrumb label', metaTitle: 'Browser title', recommended: 'Recommended badge', freeNote: 'Free plan note', proNote: 'Pro plan note', priceUnavailable: 'Unavailable price label', monthlyLabel: 'Monthly option', yearlyLabel: 'Yearly option', monthsLabel: 'Other durations suffix', perMonth: 'Monthly price suffix', durationLabel: 'Duration field label', regionLabel: 'Comparison table accessibility label', adminLabel: 'Admin action', freeGuest: 'Free guest action', freeMember: 'Free member action', plusLabel: 'Plus action', proLabel: 'Pro action', privacyNote: 'Privacy note', billingNote: 'Billing note', note: 'Supporting note', dialogTitle: 'Dialog title', dialogDescription: 'Dialog description', dialogBody: 'Dialog text', navigationTitle: 'Contents link label' };
Object.assign(labels, { breadcrumb: 'Breadcrumb label', eyebrow: 'Eyebrow text', accent: 'Highlighted heading text', primaryLabel: 'Primary button label', primaryHref: 'Primary button link', secondaryLabel: 'Secondary button label', secondaryHref: 'Secondary button link', caption: 'Image caption', captionHref: 'Image caption link', whyLabel: 'Why it matters heading', helpLabel: 'How AI helps heading', nextLabel: 'Next step heading', backLabel: 'Back to top label', parentLabel: 'Parent breadcrumb label', parentHref: 'Parent breadcrumb link', stepLabel: 'Step prefix', originalLabel: 'Original heading', rewriteLabel: 'Suggested rewrite heading', memberLabel: 'Member button label', memberHref: 'Member button link', planLabel: 'Plan button label', planHref: 'Plan button link', importsLabel: 'Imports button label', importsHref: 'Imports button link', registerLabel: 'Registration button label', registerHref: 'Registration button link', loginLabel: 'Login button label', loginHref: 'Login button link' });
const isEditorialPage = (page: Page) => page === 'explore-ai' || page === 'ai-resume-assistant';
const bodyFields = new Set(['description', 'noticeText', 'sampleNoticeText', 'privacyNote', 'billingNote', 'note', 'dialogDescription', 'dialogBody']);
const editorialFieldOrder: Partial<Record<Page, Partial<Record<string, string[]>>>> = {
    'ai-resume-assistant': { cta: ['enabled', 'title', 'description', 'memberLabel', 'memberHref', 'planLabel', 'planHref', 'importsLabel', 'importsHref', 'registerLabel', 'registerHref', 'loginLabel', 'loginHref'] },
};
const icons = ['FileText', 'BookOpen', 'BrainCircuit', 'BriefcaseBusiness', 'ChartNoAxesColumnIncreasing', 'IdCard', 'Link2', 'MessageCircle', 'RefreshCw', 'Settings', 'Shield', 'Trophy', 'UserRound', 'UsersRound', 'Eye', 'Target'];
const editorialIcons = ['BookOpen', 'CalendarDays', 'ChartNoAxesColumnIncreasing', 'ClipboardCheck', 'FileText', 'MessageSquare', 'Mic'];
const field = (key: string, label: string, kind?: EditorField['kind']): EditorField => ({key, label, kind});
const imageField = {key:'image', label:'Image', kind:'image', imageVariant:'portrait', imageSlot:'explore-feature'} as const;
const repeaters: Record<string, { title: string; fields: EditorField[]; max: number; min?: number; emptyMessage: string }> = {
    statistics: {title:'Statistics', max:12, emptyMessage:'No statistics. Add a statistic to display it.', fields:[field('value','Value'),field('title','Heading'),field('description','Description','textarea'),field('sourceLabel','Source label (optional)'),field('sourceHref','Source URL (optional)')]},
    featureCards: {title:'AI features', max:16, emptyMessage:'No AI features. Add a feature to display it.', fields:[field('id','Unique anchor ID (lowercase, hyphens allowed)'),field('label','Navigation label'),field('title','Heading'),{key:'icon',label:'Icon',kind:'select',choices:editorialIcons.map(value=>({value,label:value}))},imageField,field('why','Why it matters','textarea'),field('sourceLabel','Source label (optional)'),field('sourceHref','Source URL (optional)'),field('help','How AI helps (one item per line)','textarea'),field('promptLabel','Example heading'),field('prompt','Example prompt','textarea'),field('next','Next step','textarea'),field('action','Button label'),field('href','Button destination'),field('memberHref','Member destination (optional)'),{key:'initiallyOpen',label:'Expanded by default',kind:'select',choices:[{value:'no',label:'No'},{value:'yes',label:'Yes'}]}]},
    studies: {title:'Research studies', max:12, emptyMessage:'No research studies.', fields:[field('value','Value'),field('text','Study description','textarea'),field('label','Source label'),field('href','Source URL')]},
    steps: {title:'Steps', max:12, emptyMessage:'No steps. Add a step to display it.', fields:[field('title','Heading'),field('text','Description','textarea'),{...imageField,imageSlot:'resume-step'}]},
    examples: {title:'Review examples', max:12, emptyMessage:'No review examples.', fields:[field('title','Heading'),field('original','Original text','textarea'),field('rewrite','Suggested rewrite','textarea'),field('why','Why it helps','textarea')]},
    cards: {title:'Feature cards', max:12, fields:[{key:'title',label:'Title'},{key:'iconImage',label:'Upload icon',kind:'image',imageVariant:'icon'},{key:'description',label:'Description',kind:'textarea'},{key:'linkLabel',label:'Link label'},{key:'href',label:'Link destination'}], emptyMessage:'No feature cards. Add a card to show it on About Us.'},
    rows: {title:'Comparison rows', max:25, fields:[{key:'label',label:'Feature'},{key:'description',label:'Feature details'},{key:'icon',label:'Icon',kind:'select',choices:icons.map(value => ({value,label:value}))},{key:'free',label:'Free'},{key:'plus',label:'Plus'},{key:'pro',label:'Pro'}], emptyMessage:'No comparison rows.'},
    paragraphs: {title:'Policy paragraphs', max:12, min:1, fields:[{key:'text',label:'Paragraph text',kind:'textarea'},{key:'linkLabel',label:'Link text (optional, must occur in paragraph)'},{key:'href',label:'Link destination (optional)'}], emptyMessage:'Add a policy paragraph.'},
};

const readable = (value: string) => value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/-/g, ' ')
    .replace(/^./, letter => letter.toUpperCase());

function editorSections(props: Props) {
    const known = sections[props.page] ?? [];
    if (!props.sectionKeys) return known;
    const labels = new Map(known.map(([key, label]) => [key, label]));
    return props.sectionKeys.map(key => [key, labels.get(key) ?? readable(key)]);
}

function SectionEditor(props: Props) {
    const {page, section, content, version, mediaFields} = props;
    const info = props.registeredPage ?? pageInfo[page];
    const publicHref = page === 'compare-plans' && section.startsWith('growth-') ? '/pricing?view=membership'
        : page === 'simulator-previews' ? `/simulators/${section}`
        : page === 'public-support' ? '/help-center'
        : page === 'ai-resume-assistant' && section === 'entry' ? '/ai-resume-assistant?view=builder'
        : page === 'ai-resume-assistant' ? '/ai-resume-assistant?view=learn' : info.href;
    // Keep the multiline draft intact while typing (including trailing newlines).
    const form = useForm<{ content: Props['content']; version: number }>({ content: { ...content, ...(Array.isArray(content.featureCards) ? {
        featureCards: content.featureCards.map(row => ({ ...row, help: Array.isArray(row.help) ? row.help.join('\n') : row.help })),
    } : {}) }, version });
    const [uploadCount, setUploadCount] = useState(0);
    const uploading = uploadCount > 0;
    const trackUpload = (busy: boolean) => setUploadCount(count => Math.max(0, count + (busy ? 1 : -1)));
    const editorial = isEditorialPage(page);
    const errors = form.errors as Record<string, string>;
    const update = (key: string, value: Props['content'][string]) => form.setData('content', {...form.data.content, [key]: value});
    function save() {
        if (uploading || form.processing) return;
        form.transform(data => ({ ...data, content: { ...data.content, ...(Array.isArray(data.content.featureCards) ? {
            featureCards: data.content.featureCards.map(row => ({ ...row, help: String(row.help ?? '').split('\n').map(line => line.trim()).filter(Boolean) })),
        } : {}) } }));
        form.put(applicationUrl(`/admin/public-pages/${page === 'trends' ? 'insights' : page}/${section}`), {preserveScroll: true});
    }
    const hidden = page === 'explore-ai' ? ({banner:['breadcrumb'],features:['whyLabel','helpLabel','nextLabel'],notes:['backLabel']} as Record<string,string[]>)[section] ?? [] : [];
    const entries = Object.entries(form.data.content).filter(([key]) => !hidden.includes(key));
    const order = editorialFieldOrder[page]?.[section];
    const orderedEntries = order ? [...entries.filter(([key]) => order.includes(key)).sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])), ...entries.filter(([key]) => !order.includes(key))] : entries;
    const fields = orderedEntries.map(([key, value]) => {
            if (Array.isArray(value)) {
                const baseSchema = repeaters[key];
                const custom = (page === 'compare-plans' && key === 'rows') ? (props.comparisonPlans ?? []) : [];
                const schema = baseSchema && custom.length ? {...baseSchema, fields:[...baseSchema.fields,...custom.map(p=>field('plan_values.'+p.code,p.name+' (optional)'))]} : baseSchema;
                if (!schema) return null;
                const activeAi = page === 'explore-ai' && key === 'featureCards';
                const isLegacyRow = (row: Record<string, unknown>) => row.id === 'events';
                const editable = activeAi ? value.filter(row => !isLegacyRow(row)) : value;
                const visibleField = activeAi ? (field: EditorField, row: Record<string, unknown>) =>
                    ['label','title','why','next','action','href','memberHref'].includes(field.key)
                        || (field.key === 'image' && ['challenge','courses','interview','resume','trends'].includes(String(row.id))) : undefined;
                return <RepeatableItems key={key} {...schema} path={`content.${key}`} rows={custom.length ? editable.map(row=>({...row,...Object.fromEntries(custom.map(p=>['plan_values.'+p.code, (row.plan_values as unknown as Record<string,string> | undefined)?.[p.code] ?? '']))})) : editable}
                    errors={errors} collapsible={editorial} fixedRows={activeAi} visibleField={visibleField}
                    onUploadBusy={trackUpload} uploadEndpoint="/admin/public-pages/media"
                    onChange={rows => {
                        const next = custom.length ? rows.map(raw => {
                            const row = {...raw}; const values:Record<string,string> = {};
                            for (const p of custom) {const k='plan_values.'+p.code; const v=String(row[k] ?? '').trim(); if(v) values[p.code]=v; delete row[k];}
                            if(Object.keys(values).length) row.plan_values=values; else delete row.plan_values;
                            return row;
                        }) : activeAi ? value.map(old => isLegacyRow(old) ? old : rows.find(row => row.id === old.id) ?? old) : rows;
                        update(key, next as Record<string, string | null | string[]>[]);
                    }}/>;

            }
            if (mediaFields?.includes(key)) return <div key={key} className="pm-admin-field">
                <span className="pm-admin-field-label">{key === 'icon' ? 'Section icon' : key === 'image' ? 'Section image' : readable(key)}</span>
                <HomepageImageUploader uploadEndpoint="/admin/public-pages/media" variant={/icon/i.test(key) ? 'icon' : 'portrait'} value={String(value ?? '')} onChange={next=>update(key,next || null)} onBusyChange={trackUpload}/>
                {errors[`content.${key}`] && <span role="alert" className="pm-admin-error">{errors[`content.${key}`]}</span>}
            </div>;
            if (editorial && key === 'image') return <div key={key} className="pm-admin-field pm-admin-ai-illustration"><span className="pm-admin-field-label">Image</span><HomepageImageUploader uploadEndpoint="/admin/public-pages/media" variant="portrait" imageSlot={page === 'explore-ai' ? 'explore-hero' : 'resume-experience'} value={String(value ?? '')} onChange={next=>update(key,next)} onBusyChange={trackUpload}/>{errors[`content.${key}`] && <span role="alert" className="pm-admin-error">{errors[`content.${key}`]}</span>}</div>;
            if (editorial && key === 'enabled' && typeof value === 'boolean') return <div key={key} className="pm-admin-visibility"><label className="pm-admin-switch"><input type="checkbox" checked={value} onChange={event => update(key,event.target.checked)}/>Show section</label><span className="pm-admin-hint">{value ? 'Visible on public page' : 'Hidden on public page'}</span></div>;
            if (typeof value === 'boolean') return <label key={key} className="pm-admin-check-row"><input type="checkbox" checked={value} onChange={event => update(key,event.target.checked)}/>{labels[key] ?? readable(key)}</label>;
            const control = <ContentField key={key} label={labels[key] ?? readable(key)} value={value ?? ''} type={bodyFields.has(key) || /description|body|notice|paragraph|text/i.test(key) ? 'textarea' : 'text'} onChange={value => update(key,value)} error={errors[`content.${key}`]}/>;
            if (!editorial) return control;
            const fullWidth = bodyFields.has(key) || key === 'eyebrow' || (key === 'title' && !('accent' in form.data.content) && !(page === 'ai-resume-assistant' && section === 'banner'));
            return <div key={key} className={fullWidth ? 'pm-public-page-field-wide' : undefined}>{control}</div>;
    });
    return <form className={`pm-admin-panel pm-event-editor${editorial ? ' pm-public-page-editor' : ''}`} onSubmit={event => { event.preventDefault(); save(); }}>
        <h2>{editorSections(props).find(([key]) => key === section)?.[1]}</h2>
        {page === 'compare-plans' && <p className="pm-admin-hint">Edit display content only. Actual prices, billing durations, feature access and credits are controlled by the existing billing and entitlement system. For comparison cells use Included, Not included, or a short display value.</p>}
        {(page === 'daily-challenge' || page === 'trends') && <p className="pm-admin-hint">
            This editor changes static page copy and layout content only. Generation and publishing use the separate module schedule.
            {' '}<Link href={applicationUrl(page === 'daily-challenge' ? '/admin/ai/daily-challenge/workspace?section=setup' : '/admin/ai/insights?section=setup')}>Open generation settings</Link>
        </p>}
        {page === 'refund-policy' && <p className="pm-admin-hint">Changes become public when saved. Review policy wording before saving. Payment and refund processing are not changed by this editor.</p>}
        {editorial && <p className="pm-admin-hint">Changes are public when saved. This editor controls page content only, not AI availability or membership permissions.</p>}
        {editorial && Object.keys(errors).length > 0 && <p role="alert" className="pm-admin-error">{Object.values(errors)[0]}</p>}
        {editorial ? <fieldset disabled={uploading || form.processing} className="pm-admin-form-content pm-admin-field-grid pm-public-page-fields">{fields}</fieldset> : fields}
        {errors.version && <p role="alert" className="pm-admin-error">{errors.version}</p>}
        {errors.content && <p role="alert" className="pm-admin-error">{errors.content}</p>}
        <div className={`pm-event-editor-actions${editorial ? ' pm-public-page-actions' : ''}`}>
            {editorial && <a href={applicationUrl(publicHref)} className="pm-admin-button" target="_blank" rel="noopener noreferrer">View public page</a>}
            <button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={form.processing || uploading || !form.isDirty}>{form.processing ? 'Saving…' : uploading ? 'Uploading…' : 'Save section'}</button>
            {!editorial && <Link href={applicationUrl(publicHref)} className="pm-admin-button">View public page</Link>}
        </div>
        {form.recentlySuccessful && <p role="status">Section saved.</p>}
    </form>;
}

export default function PublicPageEditor(props: Props) {
    const base = `/admin/public-pages/${props.page === 'trends' ? 'insights' : props.page}`;
    const info = props.registeredPage ?? pageInfo[props.page];
    const { flash } = usePage<{flash?: {status?: string}}>().props;
    return <AdminLayout title={info.title} subtitle="Manage the existing public page section by section." active={base}>
        <nav className="pm-course-content-tabs pm-public-page-tabs" aria-label="Page sections">{editorSections(props).map(([key,label]) => <Link key={key} href={applicationUrl(`${base}?section=${key}`)} aria-current={props.section === key ? 'page' : undefined} className={`pm-public-page-tab${props.section === key ? ' is-active' : ''}`}><AdminTabLabel icon={key}>{label}</AdminTabLabel></Link>)}{props.page === 'trends' && <Link href={applicationUrl("/admin/insight-reports")} className="pm-public-page-tab"><AdminTabLabel icon="reports">Manage reports</AdminTabLabel></Link>}</nav>
        {flash?.status && <p className="pm-admin-hint" role="status">{flash.status}</p>}
        <SectionEditor key={`${props.page === 'trends' ? 'insights' : props.page}:${props.section}:${props.version}`} {...props}/>
    </AdminLayout>;
}
