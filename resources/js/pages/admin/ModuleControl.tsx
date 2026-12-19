import { useForm } from '@inertiajs/react';
import { useState } from 'react';
import { AdminToggleSwitch } from '@/components/admin/AdminToggleSwitch';
import { ContentField } from '@/components/admin/HomepageFields';
import { moduleStatus } from '@/components/admin/moduleStatus';
import type { Module, ModuleSetting as Setting } from '@/components/admin/moduleStatus';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { applicationUrl } from '@/lib/application-url';

type Props = { modules: Module[]; version: number; defaultMessage: string; signInMessage: string; updatedAt: string | null; updatedBy: string | null };

export default function ModuleControl(props: Props) {
    // Kept outside the editor, which restarts after each save.
    const [savedNow, setSavedNow] = useState(false);
    return <ModuleControlEditor key={props.version} {...props} savedNow={savedNow} onSaved={setSavedNow}/>;
}

function ModuleControlEditor({ modules, version, defaultMessage, signInMessage, updatedAt, updatedBy, savedNow, onSaved }: Props & { savedNow: boolean; onSaved: (saved: boolean) => void }) {
    const form = useForm({ version, modules: Object.fromEntries(modules.map(item => [item.key, { public: item.public, members: item.members, message: item.message }])) as Record<string, Setting> });
    const errors = form.errors as Record<string, string>;
    const update = (key: string, patch: Partial<Setting>) => form.setData('modules', { ...form.data.modules, [key]: { ...form.data.modules[key], ...patch } });
    const restricted = (module: Module) => !form.data.modules[module.key].members || (module.guest && !form.data.modules[module.key].public);
    const restrictedCount = modules.filter(restricted).length;

    return <AdminLayout title="Module control" subtitle="Switch whole modules on or off for public visitors and registered users." active="/admin/module-control">
        <div className="pm-admin-notice"><span>Switching a module off blocks its pages, actions and member AI requests, and hides its menu items and links. Anyone using it loses access immediately, including members in the middle of an exam or lesson. Nothing is deleted, and switching it back on restores access. Administration pages keep working, but staff browsing the site see what registered users see. Scheduled publishing keeps its own settings, and membership plans still apply to modules that are on.</span></div>
        <form className="pm-admin-panel pm-event-editor pm-page-visibility-editor" onSubmit={event => { event.preventDefault(); form.put(applicationUrl('/admin/module-control'), { preserveScroll: true, onStart: () => onSaved(false), onSuccess: () => onSaved(true) }); }}>
            <div className="pm-admin-list-heading"><h2>Modules</h2><span className="pm-admin-hint">{modules.length} modules · {restrictedCount} off or restricted</span></div>
            <fieldset disabled={form.processing} className="pm-admin-form-content pm-visibility-groups">
                {modules.map(module => {
                    const setting = form.data.modules[module.key];
                    const allOn = setting.members && (!module.guest || setting.public);
                    return <section key={module.key} className="pm-admin-repeat-card pm-visibility-row" aria-label={module.title}>
                        <div className="pm-admin-repeat-header">
                            <div className="pm-visibility-label"><strong>{module.title}</strong><p className="pm-admin-hint">{module.description}</p></div>
                            <div className="pm-visibility-state pm-module-state"><span>{moduleStatus(module, setting)}</span>
                                {module.guest && <button type="button" className="pm-admin-button pm-admin-button-quiet" aria-label={`${allOn ? 'Turn off' : 'Turn on'} ${module.title} for everyone`} onClick={() => update(module.key, { public: !allOn, members: !allOn })}>{allOn ? 'Turn off for everyone' : 'Turn on for everyone'}</button>}
                            </div>
                        </div>
                        <div className="pm-module-audiences">
                            {module.guest
                                ? <div className="pm-module-audience"><span>Public visitors</span><AdminToggleSwitch checked={setting.public} label={`${module.title} for public visitors`} disabled={form.processing} onChange={value => update(module.key, { public: value })}/></div>
                                : <div className="pm-module-audience"><span>Public visitors</span><span className="pm-admin-hint">No public pages</span></div>}
                            <div className="pm-module-audience"><span>Registered users</span><AdminToggleSwitch checked={setting.members} label={`${module.title} for registered users`} disabled={form.processing} onChange={value => update(module.key, { members: value })}/></div>
                        </div>
                        {module.guest && setting.public && !setting.members && <p className="pm-admin-hint">Visitors can open this module, but will lose access once they log in.</p>}
                        {restricted(module) && <ContentField id={`message-${module.key}`} label="Message shown to blocked users (optional)" value={setting.message} onChange={message => update(module.key, { message })}
                            hint={`Leave empty to show: “${setting.members ? signInMessage : defaultMessage}”`} error={errors[`modules.${module.key}.message`]}/>}
                    </section>;
                })}
            </fieldset>
            {Object.keys(errors).length > 0 && <p role="alert" className="pm-admin-error">{Object.values(errors)[0]}</p>}
            {savedNow && !form.isDirty && <p role="status" className="pm-admin-hint">Module settings saved.</p>}
            <div className="pm-event-editor-actions pm-public-page-actions">
                {updatedAt && <span className="pm-admin-hint">Last changed {new Date(updatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}{updatedBy ? ` by ${updatedBy}` : ''}</span>}
                <button className="pm-admin-button pm-admin-button-primary" type="submit" disabled={!form.isDirty || form.processing}>{form.processing ? 'Saving…' : 'Save changes'}</button>
            </div>
        </form>
    </AdminLayout>;
}
