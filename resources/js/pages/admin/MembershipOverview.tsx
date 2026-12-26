import { Link } from '@inertiajs/react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { applicationUrl } from '@/lib/application-url';
import { formatAmount } from '@/components/onboarding/SignupPlanCard';
import { planName, type SignupPlan } from '@/components/admin/membership/catalog';

type Props = { metrics: { total: number; plans: Record<string,number>; sources: Record<string,number>; expiring: number }; plans: SignupPlan[]; payments: { netMinor: number; reviewCount: number } | null };
export default function MembershipOverview({metrics, plans, payments}: Props) {
    const cards = [{ label: 'Members', value: metrics.total }, { label: 'Paid members', value: metrics.sources.subscription }, { label: 'Complimentary members', value: metrics.sources.complimentary }, { label: 'Terms ending within 7 days', value: metrics.expiring }];
    return <AdminLayout title="Membership overview" subtitle="Effective membership distribution and billing status." active="/admin/membership-overview" breadcrumb={['Membership & billing', 'Overview']}>
        <div className="pm-course-admin-editor">
            <section className="pm-module-plans">{cards.map(card => <article className="pm-admin-panel pm-module-plan" key={card.label}><div><h2>{card.label}</h2></div><div className="pm-module-price"><strong>{card.value.toLocaleString()}</strong></div></article>)}</section>
            <section className="pm-admin-panel pm-course-admin-section"><div className="pm-course-admin-heading"><div><h2>Effective plan distribution</h2><p>All non-administrator accounts, using paid-term precedence and valid complimentary dates.</p></div><Link className="pm-admin-button" href={applicationUrl('/admin/membership-validity?view=members')}>Find members</Link></div>
                <div className="pm-course-admin-table-scroll"><table className="pm-course-admin-table"><thead><tr><th>Plan</th><th>Members</th><th>Share</th></tr></thead><tbody>{plans.map(({code}) => <tr key={code}><td><strong>{planName(code, plans)}</strong></td><td>{(metrics.plans[code] ?? 0).toLocaleString()}</td><td>{metrics.total ? (100 * (metrics.plans[code] ?? 0) / metrics.total).toFixed(1) : '0.0'}%</td></tr>)}</tbody></table></div>
            </section>
            {payments && <section className="pm-admin-panel pm-course-admin-section"><div className="pm-course-admin-heading"><div><h2>Verified billing</h2><p>Lifetime fulfilled, verified BDT orders, excluding reversed and review orders. Simulated refills and complimentary access are not revenue.</p></div><Link className="pm-admin-button" href={applicationUrl('/admin/membership-payments')}>View orders</Link></div><div className="pm-module-plans"><article className="pm-module-plan"><h3>Net fulfilled collections</h3><strong>{formatAmount(payments.netMinor, 'BDT')}</strong></article><article className="pm-module-plan"><h3>Reconciliation backlog</h3><strong>{payments.reviewCount.toLocaleString()}</strong></article></div></section>}
        </div>
    </AdminLayout>;
}
