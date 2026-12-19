import { Link, useForm } from '@inertiajs/react';
import { ChevronRight, LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { AdminToggleSwitch } from '@/components/admin/AdminToggleSwitch';
import { ContentField } from '@/components/admin/HomepageFields';
import { moduleOff, moduleStatus } from '@/components/admin/moduleStatus';
import type { Module, ModuleSetting } from '@/components/admin/moduleStatus';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { applicationUrl } from '@/lib/application-url';

type Setting = { enabled: boolean; reason: string };
type Page = Setting & { key: string; group: string; title: string; paths: string[]; parent: string | null; module: string | null; locked: boolean; note?: string };
type Props = { pages: Page[]; version: number; modules: Module[]; moduleVersion: number; defaultModuleMessage: string };
type Group = { key: string; title: string; pages: Page[]; module?: Module };

const PROTECTED = 'protected';

export default function PageVisibility(props: Props) {
    // Kept outside the editor, which restarts after each save, so open modules and the confirmation remain.
    const [open, setOpen] = useState<string[]>([]);
    const [savedNow, setSavedNow] = useState(false);
    return <PageVisibilityEditor key={`${props.version}-${props.moduleVersion}`} {...props} open={open} setOpen={setOpen} savedNow={savedNow} onSaved={setSavedNow}/>;
}

function Section({ id, title, summary, expanded, onToggle, control, children }: { id: string; title: string; summary: string; expanded: boolean; onToggle: () => void; control?: ReactNode; children: ReactNode }) {
    return <section className="pm-visibility-module" aria-label={title}>
        <div className="pm-visibility-module-header">
            <h3><button type="button" className="pm-visibility-module-toggle" aria-expanded={expanded} aria-controls={`visibility-${id}`} onClick={onToggle}>
                <ChevronRight size={18} aria-hidden="true"/><span><strong>{title}</strong><small>{summary}</small></span>
            </button></h3>
            {control}
        </div>
        <div id={`visibility-${id}`} className="pm-visibility-module-body" hidden={!expanded}>{expanded && children}</div>
    </section>;
}

function PageVisibilityEditor({ pages, version, modules, moduleVersion, defaultModuleMessage, open, setOpen, savedNow, onSaved }: Props & { open: string[]; setOpen: (open: string[]) => void; savedNow: boolean; onSaved: (saved: boolean) => void }) {
    const editable = pages.filter(page => !page.locked);
    const locked = pages.filter(page => page.locked);
    const saved = Object.fromEntries(modules.map(item => [item.key, { public: item.public, members: item.members, message: item.message }])) as Record<string, ModuleSetting>;
    const form = useForm({ version, module_version: moduleVersion, settings: Object.fromEntries(editable.map(page => [page.key, { enabled: page.enabled, reason: page.reason }])) as Record<string, Setting>, modules: saved });
    const [search, setSearch] = useState('');
    const errors = form.errors as Record<string, string>;
    const byKey = Object.fromEntries(pages.map(page => [page.key, page]));
    const moduleByKey = Object.fromEntries(modules.map(module => [module.key, module]));

    const groups: Group[] = modules.map(module => ({ key: module.key, title: module.title, module, pages: editable.filter(page => page.module === module.key) }));
    for (const title of new Set(editable.filter(page => !page.module).map(page => page.group))) {
        groups.push({ key: `group-${title}`, title, pages: editable.filter(page => !page.module && page.group === title) });
    }

    const disabledParent = (page: Page): Page | undefined => {
        let parent = page.parent ? byKey[page.parent] : undefined;
        while (parent) {
            if (!form.data.settings[parent.key]?.enabled) return parent;
            parent = parent.parent ? byKey[parent.parent] : undefined;
        }
    };
    const isOff = (module?: Module) => Boolean(module && moduleOff(module, form.data.modules[module.key]));
    const isHidden = (page: Page) => !form.data.settings[page.key].enabled || Boolean(disabledParent(page)) || isOff(page.module ? moduleByKey[page.module] : undefined);
    const update = (key: string, patch: Partial<Setting>) => form.setData('settings', { ...form.data.settings, [key]: { ...form.data.settings[key], ...patch } });
    const updateModule = (key: string, patch: Partial<ModuleSetting>) => form.setData('modules', { ...form.data.modules, [key]: { ...form.data.modules[key], ...patch } });
    /** Page choices are kept while a module is off. Undoing an unsaved switch also restores its saved audience. */
    const switchModule = (module: Module, on: boolean) => {
        const { public: visitors, members } = on && !moduleOff(module, saved[module.key]) ? saved[module.key] : { public: on, members: on };
        updateModule(module.key, { public: visitors, members });
    };
    const switchPages = (rows: Page[], enabled: boolean) => form.setData('settings', { ...form.data.settings, ...Object.fromEntries(rows.map(page => [page.key, { ...form.data.settings[page.key], enabled }])) });

    const term = search.trim().toLowerCase();
    const matches = (page: Page, title: string) => `${page.title} ${title} ${page.paths.join(' ')}`.toLowerCase().includes(term);
    const visibleGroups = groups.map(group => ({ ...group, rows: group.pages.filter(page => matches(page, group.title)) })).filter(group => group.rows.length);
    const lockedRows = locked.filter(page => matches(page, page.group));
    // A search opens the sections it found, without changing which ones the administrator opened.
    const expanded = (key: string) => term !== '' || open.includes(key);
    const toggle = (key: string) => setOpen(open.includes(key) ? open.filter(item => item !== key) : [...open, key]);
    const hiddenCount = editable.filter(isHidden).length;

    const submit = () => {
        form.transform(data => ({ ...data, modules: Object.fromEntries(Object.entries(data.modules).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(saved[key]))) }));
        form.put(applicationUrl('/admin/page-visibility'), { preserveScroll: true, onStart: () => onSaved(false), onSuccess: () => onSaved(true) });
    };

    const pageRow = (page: Page, module?: Module) => {
        const setting = form.data.settings[page.key];
        const inherited = disabledParent(page);
        const state = isOff(module) ? 'Off with module' : inherited ? 'Hidden by parent' : setting.enabled ? 'Visible' : 'Hidden';
        return <div className="pm-admin-repeat-card pm-visibility-row" key={page.key}>
            <div className="pm-admin-repeat-header">
                <div className="pm-visibility-label"><strong>{page.title}</strong><p className="pm-admin-hint">{page.paths.join(' · ')}</p>{inherited && <p className="pm-admin-hint">Hidden by {inherited.title}</p>}</div>
                <div className="pm-visibility-state"><span>{state}</span><AdminToggleSwitch checked={setting.enabled} label={`Visibility of ${page.title}`} disabled={form.processing} onChange={enabled => update(page.key, { enabled })}/></div>
            </div>
            {!setting.enabled && <ContentField id={`reason-${page.key}`} label="Message shown to users" value={setting.reason} onChange={reason => update(page.key, { reason })} error={errors[`settings.${page.key}.reason`]}/>}
        </div>;
    };

    return <AdminLayout title="Page visibility" subtitle="Turn off a full module, or open it and hide individual pages." active="/admin/page-visibility">
        <div className="pm-admin-notice"><span>Use a module’s switch to turn off everything in it, or expand it to hide single pages. Page choices are kept while a module is off and apply again when it is turned on. Changes affect everyone on the public and member sites, including administrators. Administration pages remain accessible.</span></div>
        <form className="pm-admin-panel pm-event-editor pm-page-visibility-editor" onSubmit={event => { event.preventDefault(); submit(); }}>
            <div className="pm-admin-list-heading"><h2>Modules and pages</h2><span className="pm-admin-hint">{editable.length} pages · {hiddenCount} hidden</span></div>
            <ContentField id="page-visibility-search" label="Find any page" value={search} onChange={setSearch} hint="Search across all modules by page name or URL."/>
            {!term && <div className="pm-visibility-expand">
                <button type="button" className="pm-admin-button" onClick={() => setOpen(groups.map(group => group.key))}>Expand all</button>
                <button type="button" className="pm-admin-button" disabled={!open.length} onClick={() => setOpen([])}>Collapse all</button>
            </div>}
            <fieldset disabled={form.processing} className="pm-admin-form-content pm-visibility-groups">
                {visibleGroups.map(({ key, title, pages: all, rows, module }) => {
                    const setting = module && form.data.modules[module.key];
                    const off = isOff(module);
                    const hidden = all.filter(isHidden).length;
                    const anyVisible = all.some(page => form.data.settings[page.key].enabled);
                    const summary = `${all.length} ${all.length === 1 ? 'page' : 'pages'}${off ? ' · module off' : hidden ? ` · ${hidden} hidden` : ''}`;
                    return <Section key={key} id={key.replace(/[^a-z_-]+/gi, '-')} title={title} summary={summary} expanded={expanded(key)} onToggle={() => toggle(key)}
                        control={module && setting
                            ? <div className="pm-visibility-state"><span>{moduleStatus(module, setting)}</span><AdminToggleSwitch checked={!off} label={`Full ${title} module`} disabled={form.processing} onChange={on => switchModule(module, on)}/></div>
                            : all.length > 1 && <button type="button" className="pm-admin-button pm-admin-button-quiet" aria-label={`${anyVisible ? 'Hide' : 'Show'} all ${title} pages`} onClick={() => switchPages(all, !anyVisible)}>{anyVisible ? 'Hide all pages' : 'Show all pages'}</button>}>
                        {module && setting && off && <ContentField id={`module-message-${module.key}`} label="Message shown while this module is off (optional)" value={setting.message} onChange={message => updateModule(module.key, { message })} hint={`Leave empty to show: “${defaultModuleMessage}”`} error={errors[`modules.${module.key}.message`]}/>}
                        {module?.guest && <p className="pm-admin-hint">To turn this module off only for visitors or only for registered users, use <Link className="pm-visibility-module-link" href={applicationUrl('/admin/module-control')}>Module control</Link>.</p>}
                        {rows.map(page => pageRow(page, module))}
                    </Section>;
                })}
                {lockedRows.length > 0 && <Section id={PROTECTED} title="Protected and unavailable pages" summary={`${locked.length} pages · for reference only`} expanded={expanded(PROTECTED)} onToggle={() => toggle(PROTECTED)}>
                    {[...new Set(lockedRows.map(page => page.group))].map(category => <div key={category} className="pm-visibility-group">
                        <h4 className="pm-admin-subheading">{category}</h4>
                        {lockedRows.filter(page => page.group === category).map(page => <div className="pm-admin-repeat-card pm-visibility-row" key={page.key}>
                            <div className="pm-admin-repeat-header"><div className="pm-visibility-label"><strong>{page.title}</strong><p className="pm-admin-hint">{page.paths.join(' · ')}</p>{page.note && <p className="pm-admin-hint">{page.note}</p>}</div>
                                <span className="pm-visibility-state"><LockKeyhole size={16} aria-hidden="true"/> {page.enabled ? 'Protected' : 'Unavailable'}</span></div>
                        </div>)}
                    </div>)}
                </Section>}
                {!visibleGroups.length && !lockedRows.length && <p className="pm-admin-empty">No matching pages.</p>}
            </fieldset>
            {Object.keys(errors).length > 0 && <p role="alert" className="pm-admin-error">{Object.values(errors)[0]}</p>}
            {savedNow && !form.isDirty && <p role="status" className="pm-admin-hint">Page visibility saved.</p>}
            <div className="pm-event-editor-actions pm-public-page-actions"><button className="pm-admin-button pm-admin-button-primary" type="submit" disabled={!form.isDirty || form.processing}>{form.processing ? 'Saving…' : 'Save changes'}</button></div>
        </form>
    </AdminLayout>;
}
