import './StaffAccess.css';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { ReportRowAction, ReportRowActions } from '@/components/admin/career-trends/ReportRowActions';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { Link, useForm, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Save, X } from 'lucide-react';
import type { StaffRole } from './StaffAccess';

type Staff = { id: number; name: string; email: string; status: string; admin_role_id: number | null; manageable: boolean };
type Props = { roles: StaffRole[]; staff: { data: Staff[]; last_page: number; links: { url: string | null; label: string; active: boolean }[] } };

function PasswordField({ id, label, value, onChange, error }: { id: string; label: string; value: string; onChange: (value: string) => void; error?: string }) {
    const [visible, setVisible] = useState(false);
    return <div className="pm-admin-field">
        <label htmlFor={id}>{label}</label>
        <div className="pm-staff-password"><input id={id} required minLength={8} type={visible ? 'text' : 'password'} autoComplete="new-password" value={value} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-error` : undefined} onChange={e => onChange(e.target.value)}/><button type="button" className="pm-staff-password-toggle" aria-label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`} aria-pressed={visible} onClick={() => setVisible(v => !v)}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>
        {error && <small id={`${id}-error`} className="pm-admin-error" role="alert">{error}</small>}
    </div>;
}

function StaffRow({ person, roles }: { person: Staff; roles: StaffRole[] }) {
    const { can } = useAdminAccess();
    const form = useForm({ admin_role_id: String(person.admin_role_id ?? ''), status: person.status });
    const [editing, setEditing] = useState(false);
    const role = roles.find(item => item.id === person.admin_role_id);
    const assign = person.manageable && can('staff.assign');
    const edit = person.manageable && can('staff.edit_all');
    const editable = assign || edit;
    const isEditing = editable && editing;
    const statusLabel = person.status === 'active' ? 'Active' : 'Disabled';

    function startEditing() {
        form.reset();
        form.clearErrors();
        setEditing(true);
    }

    function cancelEditing() {
        form.reset();
        form.clearErrors();
        setEditing(false);
    }

    function save() {
        if (!isEditing || form.processing || !form.isDirty) return;
        form.put(applicationUrl(`/admin/staff-users/${person.id}`), {
            preserveScroll: true,
            onSuccess: () => setEditing(false),
        });
    }

    return <tr>
        <td><strong>{person.name}</strong><div className="pm-admin-meta">{person.email}</div></td>
        <td>{isEditing && assign ? <PMDropdown id={`staff-role-${person.id}`} aria-label={`Role for ${person.name}`} required placeholder="Select role" value={form.data.admin_role_id} onValueChange={v => form.setData('admin_role_id', v)} disabled={form.processing} invalid={!!form.errors.admin_role_id} options={roles.filter(item => item.assignable).map(item => ({ value: String(item.id), label: item.name }))}/> : role?.name ?? 'Protected role'}</td>
        <td>{isEditing && edit ? <PMDropdown id={`staff-status-${person.id}`} aria-label={`Status for ${person.name}`} required placeholder="Select status" value={form.data.status} onValueChange={v => form.setData('status', v)} disabled={form.processing} invalid={!!form.errors.status} options={[{ value: 'active', label: 'Active' }, { value: 'disabled', label: 'Disabled' }]}/> : statusLabel}</td>
        <td>
            {isEditing ? <ReportRowActions>
                <ReportRowAction icon={Save} label={`Save changes for ${person.name}`} disabled={form.processing || !form.isDirty} onClick={save}/>
                <ReportRowAction icon={X} label={`Cancel editing ${person.name}`} disabled={form.processing} onClick={cancelEditing}/>
            </ReportRowActions> : editable ? <ReportRowActions>
                <ReportRowAction icon={Pencil} label={`Edit ${person.name}`} onClick={startEditing}/>
            </ReportRowActions> : <span className="pm-admin-meta">Protected</span>}
            {isEditing && Object.values(form.errors).map(error => <p key={error} className="pm-admin-error" role="alert">{error}</p>)}
        </td>
    </tr>;
}

export default function StaffUsers({ roles, staff }: Props) {
    const { can } = useAdminAccess();
    const [adding, setAdding] = useState(false);
    const available = roles.filter(item => item.assignable);
    const create = useForm({ name: '', email: '', password: '', password_confirmation: '', admin_role_id: '' });
    const { flash } = usePage<{ flash?: { status?: string } }>().props;
    function close() { create.reset(); create.clearErrors(); setAdding(false); }
    const mayCreate = can('staff.create') && can('staff.assign') && available.length > 0;
    return <AdminLayout active="/admin/staff-users" title="Staff Users" breadcrumb={['PMwaypoint', 'Settings', 'Staff Users']} subtitle="Manage administrative accounts separately from public members.">
        {flash?.status && <p className="pm-admin-notice pm-admin-notice-success" role="status">{flash.status}</p>}
        <section className="pm-admin-panel pm-course-admin-section">
            <div className="pm-access-toolbar pm-access-list-heading"><div><h2>Staff user list</h2><p className="pm-admin-meta">Assign roles and control staff account access.</p></div>{mayCreate && !adding && <button type="button" className="pm-admin-button pm-admin-button-primary" onClick={() => setAdding(true)}><Plus size={17}/> Add staff user</button>}</div>
            {adding && mayCreate && <form noValidate className="pm-course-admin-section pm-staff-create" onSubmit={e => { e.preventDefault(); create.post(applicationUrl('/admin/staff-users'), { preserveScroll: true, onSuccess: close }); }}>
                <h3>Create staff user</h3>
                <div className="pm-course-admin-fields">
                    <label className="pm-admin-field"><span>Name</span><input required type="text" autoComplete="off" value={create.data.name} aria-invalid={!!create.errors.name || undefined} onChange={e => create.setData('name', e.target.value)}/>{create.errors.name && <small className="pm-admin-error" role="alert">{create.errors.name}</small>}</label>
                    <label className="pm-admin-field"><span>Email</span><input required type="email" autoComplete="off" value={create.data.email} aria-invalid={!!create.errors.email || undefined} onChange={e => create.setData('email', e.target.value)}/>{create.errors.email && <small className="pm-admin-error" role="alert">{create.errors.email}</small>}</label>
                    <PasswordField id="staff-password" label="Password" value={create.data.password} onChange={v => create.setData('password', v)} error={create.errors.password}/>
                    <PasswordField id="staff-confirm-password" label="Confirm password" value={create.data.password_confirmation} onChange={v => create.setData('password_confirmation', v)} error={create.errors.password_confirmation}/>
                    <AdminChoice id="new-staff-role" label="Role" required value={create.data.admin_role_id} onChange={v => create.setData('admin_role_id', v)} options={available.map(role => ({ value: String(role.id), label: role.name }))} placeholder="Select role" error={create.errors.admin_role_id}/>
                </div>
                <p className="pm-admin-meta">Use at least 8 characters, including a letter, a number and a special character.</p>
                <div className="pm-staff-form-actions"><button type="button" className="pm-admin-button" disabled={create.processing} onClick={close}><X size={17}/> Cancel</button><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={create.processing}><Plus size={17}/> {create.processing ? 'Creating…' : 'Create user'}</button></div>
            </form>}
            <div className="pm-course-admin-table-scroll"><table className="pm-course-admin-table pm-staff-users pm-staff-user-list"><thead><tr><th>Staff user</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>{staff.data.map(person => <StaffRow key={`${person.id}:${person.admin_role_id}:${person.status}`} person={person} roles={roles}/>)}</tbody></table>{staff.data.length === 0 && <p className="pm-access-empty">No staff accounts created yet.</p>}</div>
            {staff.last_page > 1 && <div className="pm-admin-editor-actions">{staff.links.filter(item => item.url).map((item, i) => <Link key={i} href={item.url!} className={`pm-admin-button ${item.active ? 'pm-admin-button-primary' : 'pm-admin-button-quiet'}`} preserveScroll>{item.label.replace(/&laquo;/g, '‹').replace(/&raquo;/g, '›')}</Link>)}</div>}
        </section>
    </AdminLayout>;
}
