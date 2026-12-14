import './StaffAccess.css';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { useForm, usePage } from '@inertiajs/react';
import { Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { StaffRole } from './StaffAccess';

function RoleRow({ role }: { role: StaffRole }) {
    const { can, access } = useAdminAccess();
    const form = useForm({ name: role.name, level: String(role.level) });
    const removal = useForm<{ role?: string }>({});
    const [editing, setEditing] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const editable = role.manageable && can('roles.edit_all');
    const deletable = role.manageable && can('roles.delete');
    const maxLevel = (access?.level ?? 1) - 1;
    return <tr>
        <td>{editing && editable ? <div className="pm-admin-field"><input aria-label={`Role name: ${role.name}`} required maxLength={100} value={form.data.name} onChange={e => form.setData('name', e.target.value)}/>{form.errors.name && <small className="pm-admin-error">{form.errors.name}</small>}</div> : <strong>{role.name}</strong>}</td>
        <td>{editing && editable ? <div className="pm-admin-field pm-role-level"><input type="number" aria-label={`Authority level: ${role.name}`} min={1} max={maxLevel} value={form.data.level} onChange={e => form.setData('level', e.target.value)}/>{form.errors.level && <small className="pm-admin-error">{form.errors.level}</small>}</div> : role.is_system ? '100 (highest)' : role.level}</td>
        <td>{role.is_system ? 'Full access' : role.permissions.length}</td>
        <td><div className="pm-role-actions">
            {role.is_system ? <span className="pm-admin-meta">System role · protected</span> : editing && editable ? <>
                <button type="button" className="pm-admin-button pm-admin-button-primary" disabled={!form.isDirty || form.processing} onClick={() => form.patch(applicationUrl(`/admin/master-data/roles/${role.id}`), { preserveScroll: true, onSuccess: () => { form.setDefaults({ name: form.data.name, level: form.data.level }); setEditing(false); } })}><Save size={16}/> Save</button>
                <button type="button" className="pm-admin-button" disabled={form.processing} onClick={() => { form.reset(); form.clearErrors(); setEditing(false); }}><X size={16}/> Cancel</button>
            </> : confirmDelete && deletable ? <>
                <span className="pm-admin-meta">Delete this role?</span><button type="button" className="pm-admin-button pm-role-delete" disabled={removal.processing} onClick={() => removal.delete(applicationUrl(`/admin/master-data/roles/${role.id}`), { preserveScroll: true, onFinish: () => setConfirmDelete(false) })}>Confirm delete</button>
                <button type="button" className="pm-admin-button" disabled={removal.processing} onClick={() => setConfirmDelete(false)}>Cancel</button>
            </> : <>
                {editable && <button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={() => { removal.clearErrors(); setEditing(true); }}><Pencil size={16}/> Edit</button>}
                {deletable && <button type="button" className="pm-admin-button pm-role-delete" onClick={() => { removal.clearErrors(); setConfirmDelete(true); }}><Trash2 size={16}/> Delete</button>}
                {!editable && !deletable && <span className="pm-admin-meta">Protected</span>}
            </>}
        </div>{removal.errors.role && <p className="pm-admin-error" role="alert">{removal.errors.role}</p>}</td>
    </tr>;
}

export default function StaffRoles({ roles }: { roles: StaffRole[] }) {
    const { can, access } = useAdminAccess();
    const form = useForm({ name: '', level: '1' });
    const { flash } = usePage<{ flash?: { status?: string } }>().props;
    const maxLevel = (access?.level ?? 1) - 1;
    return <AdminLayout active="/admin/master-data/roles" selectedCatalogCategory="admin_role" title="Roles" breadcrumb={['PMwaypoint', 'Master Data', 'Roles']} subtitle="Create and maintain staff roles and their authority levels.">
        {flash?.status && <p className="pm-admin-notice pm-admin-notice-success" role="status">{flash.status}</p>}
        {can('roles.create') && maxLevel >= 1 && <form noValidate className="pm-admin-panel pm-course-admin-section" onSubmit={e => { e.preventDefault(); form.post(applicationUrl('/admin/master-data/roles'), { preserveScroll: true, onSuccess: () => form.reset() }); }}>
            <div className="pm-course-admin-section-heading"><h2>Create role</h2><p>Higher levels have greater authority. New roles start without permissions.</p></div>
            <div className="pm-access-toolbar pm-role-create-toolbar">
                <label className="pm-admin-field"><span>Role name</span><input required maxLength={100} placeholder="e.g. Course Manager" value={form.data.name} onChange={e => form.setData('name', e.target.value)}/>{form.errors.name && <small className="pm-admin-error" role="alert">{form.errors.name}</small>}</label>
                <label className="pm-admin-field pm-role-level"><span>Authority level (1–{maxLevel})</span><input type="number" required min={1} max={maxLevel} value={form.data.level} onChange={e => form.setData('level', e.target.value)}/>{form.errors.level && <small className="pm-admin-error" role="alert">{form.errors.level}</small>}</label>
                <button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={form.processing}><Plus size={17}/> Add role</button>
            </div>
        </form>}
        <section className="pm-admin-panel pm-course-admin-section">
            <div className="pm-course-admin-section-heading"><h2>Role list</h2><p>Admin has full access automatically. Assigned roles must be reassigned before deletion.</p></div>
            <div className="pm-course-admin-table-scroll"><table className="pm-course-admin-table pm-staff-users"><thead><tr><th>Role name</th><th>Authority level</th><th>Granted permissions</th><th>Actions</th></tr></thead><tbody>{roles.map(role => <RoleRow key={`${role.id}:${role.name}:${role.level}`} role={role}/>)}</tbody></table></div>
        </section>
    </AdminLayout>;
}
