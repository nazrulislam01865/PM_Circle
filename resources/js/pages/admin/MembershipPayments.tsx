import { router } from '@inertiajs/react';
import { useState } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { applicationUrl } from '@/lib/application-url';
import { formatAmount } from '@/components/onboarding/SignupPlanCard';
import { dateLabel, paymentStatus } from '@/components/admin/membership/presentation';

type Order = { id: number; uuid: string; name: string; product_type: string; provider: string; status: string; amount_minor: number; currency: string; verified_at: string | null; reversed_at: string | null; created_at: string };
type Filters = { status: string; product: string };
const path = '/admin/membership-payments';
export default function MembershipPayments({orders, filters, nextCursor, previousCursor}: {orders: Order[]; filters: Filters; nextCursor: string | null; previousCursor: string | null}) {
    const [values, setValues] = useState(filters);
    const [busy, setBusy] = useState(false);
    const visit = (cursor?: string | null) => router.get(applicationUrl(path), { ...(cursor ? filters : values), ...(cursor ? {cursor} : {}) }, { preserveScroll: true, preserveState: true, onStart: () => setBusy(true), onFinish: () => setBusy(false) });
    return <AdminLayout active={path} title="Payments & orders" subtitle="Read-only verified order and reconciliation history." breadcrumb={['Membership & billing', 'Payments & orders']}>
        <section className="pm-admin-panel pm-course-admin-section">
            <p>Payment initiation, refunds and fulfillment remain controlled by the verified payment pipeline. No manual approval or charge actions are available here.</p>
            <form className="pm-admin-field-grid" onSubmit={event => {event.preventDefault(); visit();}}>
                <div className="pm-admin-field"><label htmlFor="membership-payment-status">Status</label><PMDropdown id="membership-payment-status" value={values.status} placeholder="All statuses" options={['','pending','initiation_unknown','paid','refunded','reversal_review','fulfillment_review'].map(value=>({value, label:value ? paymentStatus(value) : 'All statuses'}))} onValueChange={status=>setValues(old=>({...old,status}))}/></div>
                <div className="pm-admin-field"><label htmlFor="membership-payment-product">Product</label><PMDropdown id="membership-payment-product" value={values.product} placeholder="All products" options={[{value:'',label:'All products'},{value:'membership',label:'Membership'},{value:'ai_credit',label:'AI credits'}]} onValueChange={product=>setValues(old=>({...old,product}))}/></div>
                <div className="pm-course-admin-wide"><button className="pm-admin-button pm-admin-button-primary" disabled={busy}>Apply filters</button></div>
            </form>
            <div className="pm-course-admin-table-scroll" role="region" aria-label="Payment orders" tabIndex={0}><table className="pm-course-admin-table"><thead><tr><th>Order / member</th><th>Product / provider</th><th>Amount</th><th>Status</th><th>Verified / reversed</th></tr></thead><tbody>{orders.map(order=><tr key={order.id}><td><strong>#{order.id} · {order.name}</strong><small>{order.uuid}</small><small>{dateLabel(order.created_at)}</small></td><td>{order.product_type === 'membership' ? 'Membership' : 'AI credits'}<small>{order.provider}</small></td><td>{formatAmount(Number(order.amount_minor),order.currency)}</td><td><span className="pm-course-admin-status">{paymentStatus(order.status)}</span></td><td>{dateLabel(order.verified_at)}{order.reversed_at && <small>Reversed: {dateLabel(order.reversed_at)}</small>}</td></tr>)}{!orders.length && <tr><td colSpan={5}>No orders match these filters.</td></tr>}</tbody></table></div>
            <div className="pm-admin-editor-actions"><button className="pm-admin-button" type="button" disabled={busy || !previousCursor} onClick={()=>visit(previousCursor)}>Previous</button><button className="pm-admin-button" type="button" disabled={busy || !nextCursor} onClick={()=>visit(nextCursor)}>Next</button></div>
        </section>
    </AdminLayout>;
}
