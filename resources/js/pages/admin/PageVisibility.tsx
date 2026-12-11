import { applicationUrl } from '@/lib/application-url';
import { AdminTabLabel } from '@/components/admin/AdminTabLabel';
import { useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { ContentField } from '@/components/admin/HomepageFields';
import { AdminToggleSwitch } from '@/components/admin/AdminToggleSwitch';
import { LockKeyhole } from 'lucide-react';

type Setting = { enabled: boolean; reason: string };
type Page = Setting & { key: string; group: string; title: string; paths: string[]; parent: string | null; locked: boolean; note?: string };

export default function PageVisibility(props: { pages: Page[]; version: number }) {
    return <PageVisibilityEditor key={props.version} {...props}/>;
}

function PageVisibilityEditor({ pages, version }: { pages: Page[]; version: number }) {
    const form = useForm({ version, settings: Object.fromEntries(pages.filter(page => !page.locked).map(page => [page.key, { enabled: page.enabled, reason: page.reason }])) as Record<string, Setting> });
    const { flash } = usePage<{ flash?: { status?: string } }>().props;
    const groups = [...new Set(pages.map(page => page.group))];
    const [group, setGroup] = useState('All');
    const [search, setSearch] = useState('');
    const errors = form.errors as Record<string, string>;
    const byKey = Object.fromEntries(pages.map(page => [page.key, page]));
    const disabledParent = (page: Page): Page | undefined => {
        let parent = page.parent ? byKey[page.parent] : undefined;
        while (parent) {
            if (!form.data.settings[parent.key]?.enabled) return parent;
            parent = parent.parent ? byKey[parent.parent] : undefined;
        }
    };
    const term = search.trim().toLowerCase();
    const filtered = pages.filter(page => (term || group === 'All' || group === page.group) && `${page.title} ${page.group} ${page.paths.join(' ')}`.toLowerCase().includes(term));
    const update = (key: string, patch: Partial<Setting>) => form.setData('settings', { ...form.data.settings, [key]: { ...form.data.settings[key], ...patch } });
    const hiddenCount = pages.filter(page => !page.locked && (!form.data.settings[page.key].enabled || disabledParent(page))).length;
    const editableCount = pages.filter(page => !page.locked).length;
    return <AdminLayout title="Page visibility" subtitle="Manage public pages, member workspaces and their individual screens." active="/admin/page-visibility">
        <div className="pm-admin-notice"><span>Switch off a page to hide it from users. Entire-workspace switches also hide their child screens. Hidden pages are unavailable to everyone on the public and member sites, including administrators. Administration pages remain accessible. Protected account, legal and security pages and currently unavailable routes are listed for reference.</span></div>
        <form className="pm-admin-panel pm-event-editor pm-page-visibility-editor" onSubmit={event => { event.preventDefault(); form.put(applicationUrl('/admin/page-visibility'), { preserveScroll: true }); }}>
            <div className="pm-admin-list-heading"><h2>Page availability</h2><span className="pm-admin-hint">{editableCount} configurable · {hiddenCount} hidden · {pages.length - editableCount} protected or unavailable</span></div>
            <ContentField id="page-visibility-search" label="Find any page" value={search} onChange={setSearch} hint="Search across all categories by page name or URL."/>
            <nav className="pm-course-content-tabs pm-public-page-tabs pm-visibility-tabs" aria-label="Page categories">{['All', ...groups].map(item => <button key={item} type="button" className={`pm-public-page-tab${item === group && !term ? ' is-active' : ''}`} aria-pressed={item === group && !term} onClick={() => { setGroup(item); setSearch(''); }}><AdminTabLabel icon={item}>{item} ({item === 'All' ? pages.length : pages.filter(page => page.group === item).length})</AdminTabLabel></button>)}</nav>
            <fieldset disabled={form.processing} className="pm-admin-form-content pm-visibility-groups">
                {groups.map(category => {
                    const rows = filtered.filter(page => page.group === category);
                    if (!rows.length) return null;
                    return <section key={category} className="pm-visibility-group" aria-label={category}>
                        <h3 className="pm-admin-subheading">{category} <span className="pm-admin-hint">({rows.length})</span></h3>
                        {rows.map(page => {
                            const setting = form.data.settings[page.key];
                            const inherited = !page.locked ? disabledParent(page) : undefined;
                            return <div className="pm-admin-repeat-card pm-visibility-row" key={page.key}>
                                <div className="pm-admin-repeat-header"><div className="pm-visibility-label"><strong>{page.title}</strong><p className="pm-admin-hint">{page.paths.join(' · ')}</p>{page.note && <p className="pm-admin-hint">{page.note}</p>}{inherited && <p className="pm-admin-hint">Hidden by {inherited.title}</p>}</div>
                                    {page.locked ? <span className="pm-visibility-state"><LockKeyhole size={16} aria-hidden="true"/> {page.enabled ? 'Protected' : 'Unavailable'}</span> : <div className="pm-visibility-state"><span>{inherited ? 'Hidden by parent' : setting.enabled ? 'Visible' : 'Hidden'}</span><AdminToggleSwitch checked={setting.enabled} label={`Visibility of ${page.title}`} disabled={form.processing} onChange={enabled => update(page.key, { enabled })}/></div>}
                                </div>
                                {!page.locked && !setting.enabled && <ContentField id={`reason-${page.key}`} label="Message shown to users" value={setting.reason} onChange={reason => update(page.key, { reason })} error={errors[`settings.${page.key}.reason`]}/>}
                            </div>;
                        })}
                    </section>;
                })}
                {!filtered.length && <p className="pm-admin-empty">No matching pages.</p>}
            </fieldset>
            {Object.keys(errors).length > 0 && <p role="alert" className="pm-admin-error">{Object.values(errors)[0]}</p>}
            {(form.recentlySuccessful || flash?.status === 'Page visibility saved.') && <p role="status" className="pm-admin-hint">Page visibility saved.</p>}
            <div className="pm-event-editor-actions pm-public-page-actions"><button className="pm-admin-button pm-admin-button-primary" type="submit" disabled={!form.isDirty || form.processing}>{form.processing ? 'Saving…' : 'Save changes'}</button></div>
        </form>
    </AdminLayout>;
}
