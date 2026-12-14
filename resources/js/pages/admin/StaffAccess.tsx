import './StaffAccess.css';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Save, Search, ShieldCheck, X } from 'lucide-react';

export type StaffRole = { id: number; name: string; permissions: string[]; level: number; is_system: boolean; manageable: boolean; assignable: boolean };
type Module = { label: string; group: string; sections: string[]; grants: Record<string, string[]> };
const columns = [['view','View'],['create','Create'],['edit_own','Edit own'],['edit_all','Edit all'],['delete','Delete'],['assign','Assign'],['link','Link'],['export','Export'],['manage','Manage'],['upload','Upload / import'],['publish','Publish']] as const;
const viewKey = (permission: string) => `${permission.split('.')[0]}.view`;

function MatrixCheckbox({ label, text, title, checked, mixed = false, disabled, onChange }: { label: string; text: string; title: string; checked: boolean; mixed?: boolean; disabled: boolean; onChange: (checked: boolean) => void }) {
    return <label className={`pm-matrix-check${disabled ? ' is-readonly' : ''}`} title={title}>
        <input type="checkbox" aria-label={label} checked={checked} disabled={disabled} ref={node => { if (node) node.indeterminate = mixed; }} onChange={e => onChange(e.target.checked)}/>
        <span className="pm-matrix-check-mark" aria-hidden="true"/>
        <span className="pm-matrix-check-text">{text}</span>
    </label>;
}

export default function StaffAccess({ modules, roles }: { modules: Record<string, Module>; roles: StaffRole[] }) {
    const { can } = useAdminAccess();
    const [selected, setSelected] = useState<number | null>(roles.find(item => item.manageable)?.id ?? roles[0]?.id ?? null);
    const [search, setSearch] = useState('');
    const current = roles.find(item => item.id === selected);
    const form = useForm({ permissions: current?.permissions ?? [] });
    const { flash } = usePage<{ flash?: { status?: string } }>().props;
    const editable = !!current?.manageable && can('access.manage');
    const selectedKeys = new Set(form.data.permissions);
    const allRows = Object.entries(modules).filter(([, module]) => Object.values(module.grants).some(keys => keys.length > 0));
    const rows = allRows.filter(([, m]) => `${m.label} ${m.group} ${m.sections.join(' ')}`.toLowerCase().includes(search.trim().toLowerCase()));
    const isGrantable = (permission: string) => can(permission) && can(viewKey(permission));
    function choose(id: number | null) {
        if (form.isDirty && !window.confirm('Discard unsaved permission changes?')) return;
        setSelected(id);
        const keys = roles.find(item => item.id === id)?.permissions ?? [];
        form.setData('permissions', keys);
        form.setDefaults('permissions', keys);
        form.clearErrors();
    }
    function toggle(keys: string[], checked: boolean) {
        if (!editable || form.processing || !keys.length || !keys.every(isGrantable)) return;
        const next = new Set(form.data.permissions);
        for (const key of keys) {
            if (checked) {
                next.add(key);
                next.add(viewKey(key));
            } else {
                next.delete(key);
                if (key === viewKey(key)) {
                    for (const item of next) if (viewKey(item) === key) next.delete(item);
                }
            }
        }
        form.setData('permissions', [...next]);
    }
    function checkbox(keys: string[], label: string, text: string, row = false) {
        if (!keys.length) return null;
        const allowed = keys.every(isGrantable);
        const count = keys.filter(key => current?.is_system || selectedKeys.has(key)).length;
        const checked = count === keys.length;
        const mixed = count > 0 && !checked;
        const title = current?.is_system ? 'Automatically granted to Admin' : !editable ? 'This role is read-only' : !allowed ? 'You do not hold all of these permissions' : row ? 'Select or clear all available actions in this module' : `${label}${mixed ? ' (partially granted)' : ''}`;
        return <MatrixCheckbox label={label} text={text} title={title} checked={checked} mixed={mixed} disabled={!allowed || !editable || form.processing} onChange={value => toggle(keys, value)}/>;
    }
    const totalModules = allRows.filter(([, m]) => current?.is_system || Object.values(m.grants).flat().some(key => selectedKeys.has(key))).length;
    return <AdminLayout active="/admin/staff-access" title="Access Roles & Permissions" breadcrumb={['PMwaypoint', 'Settings', 'Access Roles & Permissions']} subtitle="Select a role and configure its access to each module.">
        {flash?.status && <p className="pm-admin-notice pm-admin-notice-success" role="status">{flash.status}</p>}
        <form className="pm-admin-panel pm-course-admin-section pm-access-panel" onSubmit={e => { e.preventDefault(); if (editable && selected !== null) form.put(applicationUrl(`/admin/staff-access/roles/${selected}`), { preserveScroll: true, onSuccess: () => form.setDefaults('permissions', form.data.permissions) }); }}>
            <div className="pm-course-admin-section-heading"><h2>Permission matrix</h2><p>Only actions available in each module are listed. Selecting an action also grants its required View access.</p></div>
            <div className="pm-access-toolbar pm-access-filters">
                <AdminChoice id="staff-access-role" label="Select role" value={selected === null ? '' : String(selected)} options={roles.map(item => ({ value: String(item.id), label: item.name }))} onChange={value => choose(value ? Number(value) : null)} placeholder="Choose a role" disabled={form.processing}/>
                <div className="pm-admin-field pm-access-search-field"><label htmlFor="staff-module-search">Search modules</label><div className="pm-access-search"><Search size={17} aria-hidden="true"/><input id="staff-module-search" type="search" placeholder="Search by module or section" value={search} onChange={e => setSearch(e.target.value)}/>{search && <button type="button" className="pm-access-clear" aria-label="Clear module search" onClick={() => setSearch('')}><X size={16}/></button>}</div></div>
            </div>
            {current ? <>
                <div className="pm-access-summary"><div className="pm-access-summary-role"><strong>{current.name}</strong>{current.is_system ? <span className="pm-role-full"><ShieldCheck size={16}/> Full access · system role</span> : <span>{totalModules} of {allRows.length} modules · {form.data.permissions.length} permissions selected</span>}{!editable && !current.is_system && <span>Read-only</span>}</div><span>{rows.length} modules shown</span></div>
                <div className="pm-access-scroll">
                    {rows.length ? <table className="pm-staff-matrix">
                        <thead><tr><th scope="col">Module</th><th scope="col">Available permissions</th></tr></thead>
                        <tbody>{rows.map(([key, module]) => {
                            const supported = columns.filter(([action]) => (module.grants[action]?.length ?? 0) > 0);
                            const rowKeys = [...new Set(Object.values(module.grants).flat())];
                            return <tr key={key}>
                                <th scope="row" title={module.sections.join(' · ')}><strong>{module.label}</strong><small>{module.group}</small></th>
                                <td><div className="pm-matrix-actions">
                                    {supported.length > 1 && <div className="pm-matrix-all">{checkbox(rowKeys, `${module.label}: all actions`, 'All actions', true)}</div>}
                                    {supported.map(([action, label]) => <div className="pm-matrix-action" key={action}>{checkbox(module.grants[action], `${module.label}: ${label}`, label)}</div>)}
                                </div></td>
                            </tr>;
                        })}</tbody>
                    </table> : <p className="pm-access-empty">No matching modules.</p>}
                </div>
                {Object.values(form.errors).map(error => <p className="pm-admin-error" role="alert" key={error}>{error}</p>)}
                <div className="pm-access-save"><div className="pm-access-legend"><span><i className="pm-legend-box is-checked"/> Granted</span><span><i className="pm-legend-box is-mixed"/> Partial</span><span><i className="pm-legend-box"/> Available</span><span><i className="pm-legend-box is-disabled"/> Read-only / protected</span></div>{editable && <button className="pm-admin-button pm-admin-button-primary" type="submit" disabled={form.processing || !form.isDirty}><Save size={17}/> {form.processing ? 'Saving…' : 'Save permissions'}</button>}</div>
                <p className="pm-access-help">A partial check means that only some sections have been granted that action. Selecting it grants the action across the module; clearing it removes the grant. Read-only actions are real permissions that cannot be changed by the current user.</p>
            </> : <p className="pm-access-empty">Select a role to configure permissions.</p>}
        </form>
    </AdminLayout>;
}
