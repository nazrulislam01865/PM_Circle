import { useForm, usePage } from '@inertiajs/react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { Save } from 'lucide-react';

type Values = { signup: boolean; switching: boolean; admin_grants: boolean; notifications: boolean };
const path = '/admin/membership-settings';
const fields: {key: keyof Values; title: string; detail: string}[] = [
    {key:'signup',title:'Complimentary signup',detail:'Allow eligible new members to select a non-paid plan.'},
    {key:'switching',title:'Self-service complimentary switching',detail:'Allow members to switch complimentary plans. This does not collect payment.'},
    {key:'admin_grants',title:'Administrator complimentary grants',detail:'Allow authorized staff to grant or adjust complimentary terms.'},
    {key:'notifications',title:'Membership notifications',detail:'Send existing activation, allowance and 7/3/1-day expiry notices.'},
];
export default function MembershipSettings({settings, suspended}: {settings:{revision:number;values:Values};suspended:boolean}) {
    const {can} = useAdminAccess();
    const {flash} = usePage<{flash?:{status?:string}}>().props;
    const form = useForm({...settings.values, revision:settings.revision});
    const stale = form.data.revision !== settings.revision;
    return <AdminLayout active={path} title="Membership settings" subtitle="Central operational controls. Existing valid terms are independent of signup and switching." breadcrumb={['Membership & billing','Settings']}>
        {flash?.status && <p className="pm-admin-notice pm-admin-notice-success" role="status">{flash.status}</p>}
        <section className="pm-admin-panel pm-course-admin-section"><h2>Membership operations</h2><p>Changes take effect on subsequent requests. Existing paid subscriptions and credit balances are not rewritten.</p>
            <form className="pm-admin-field-grid" onSubmit={event=>{event.preventDefault(); if(can('membership_settings.manage') && !stale && window.confirm('Apply these membership operations settings?')) form.put(applicationUrl(path), {preserveScroll:true, onSuccess:page=>{const current=(page.props as unknown as {settings:{revision:number;values:Values}}).settings; form.setData({...current.values,revision:current.revision});}});}}>
                {fields.map(field=><div key={field.key} className="pm-course-admin-wide pm-admin-field"><label><input type="checkbox" checked={form.data[field.key]} disabled={!can('membership_settings.manage') || form.processing || stale} onChange={event=>form.setData(field.key,event.target.checked)}/> {field.title}</label><small>{field.detail}</small></div>)}
                {Object.values(form.errors).map((error,index)=><small key={index} className="pm-admin-error" role="alert">{error}</small>)}
                {stale && <p className="pm-admin-error" role="alert">Another administrator saved settings. Reload before editing.</p>}
                <div className="pm-course-admin-wide pm-admin-editor-actions"><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={!can('membership_settings.manage') || stale || form.processing}><Save size={16}/> Save settings</button><button type="button" className="pm-admin-button" disabled={form.processing} onClick={()=>{form.setData({...settings.values,revision:settings.revision});form.clearErrors();}}>Reset</button></div>
            </form>
        </section>
        <section className="pm-admin-panel pm-course-admin-section"><h2>Deployment safety</h2><p>Complimentary access: <strong>{suspended ? 'Suspended by deployment configuration' : 'Existing valid terms honoured'}</strong>.</p><p>The emergency suspension remains a deployment-level control. It overrides grant, signup and switching settings. Paid renewal and payment verification rules are unchanged.</p></section>
    </AdminLayout>;
}
