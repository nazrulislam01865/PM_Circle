import { useState } from 'react';
import { Head, Link, router } from '@inertiajs/react';
import { Search } from 'lucide-react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { LinkedPagination } from '@/components/pm/Pagination';
import { applicationUrl } from '@/lib/application-url';
import type { PageResult } from '@/types/public-content';

type Subscriber = {
    user_id: number;
    name: string;
    email: string;
    email_verified_at: string | null;
    created_at: string;
};

const root = '/admin/insight-reports/subscribers';

export default function InsightSubscribers({ subscribers, search }: { subscribers: PageResult<Subscriber>; search: string }) {
    const [value, setValue] = useState(search);
    const countLabel = `${subscribers.total} ${search ? 'matching' : 'active'} ${subscribers.total === 1 ? 'subscription' : 'subscriptions'}`;

    return (
        <AdminLayout title="Insights subscribers" subtitle="Members subscribed to the weekly Insights email." active={root} selectedTrendSection="subscribers">
            <Head title="Insights subscribers" />
            <section className="pm-admin-panel pm-insight-subscribers">
                <div className="pm-insight-subscriber-toolbar">
                    <p className="pm-insight-subscriber-count" role="status">{countLabel}</p>
                    <form role="search" className="pm-insight-subscriber-search" onSubmit={event => {
                        event.preventDefault();
                        router.get(applicationUrl(root), { search: value }, { preserveScroll: true });
                    }}>
                        <label className="pm-admin-field">
                            <span className="pm-admin-field-label">Search subscribers</span>
                            <input type="search" value={value} maxLength={120} onChange={event => setValue(event.target.value)} placeholder="Name or email" />
                        </label>
                        <div className="pm-insight-subscriber-actions">
                            <button type="submit" className="pm-admin-button pm-admin-button-primary"><Search size={16} aria-hidden="true" />Search</button>
                            <Link className="pm-admin-button" href={applicationUrl(root)}>Clear</Link>
                        </div>
                    </form>
                </div>
                <div className="pm-course-admin-table-scroll" role="region" aria-label="Insights subscribers table" tabIndex={0}>
                    <table className="pm-course-admin-table">
                        <thead><tr><th scope="col">Member</th><th scope="col">Email</th><th scope="col">Verification</th><th scope="col">Subscribed on</th></tr></thead>
                        <tbody>
                            {subscribers.data.map(subscriber => (
                                <tr key={subscriber.user_id}>
                                    <td>{subscriber.name}</td>
                                    <td>{subscriber.email}</td>
                                    <td><span className={`pm-course-admin-status${subscriber.email_verified_at ? ' is-published' : ''}`}>{subscriber.email_verified_at ? 'Verified' : 'Unverified'}</span></td>
                                    <td>{subscriber.created_at}</td>
                                </tr>
                            ))}
                            {!subscribers.data.length && <tr><td colSpan={4} className="pm-insight-subscriber-empty">{search ? 'No matching subscribers.' : 'No subscribers yet.'}</td></tr>}
                        </tbody>
                    </table>
                </div>
                <LinkedPagination links={subscribers.links} label="Subscriber pages" />
            </section>
        </AdminLayout>
    );
}
