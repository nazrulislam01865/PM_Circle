import { applicationUrl } from '@/lib/application-url';
import { useForm } from '@inertiajs/react';
import { ExternalLink, Save } from 'lucide-react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { LinkedPagination } from '@/components/pm/Pagination';

type Subscriber = {
    id: number;
    full_name: string;
    profession: string;
    email: string;
    created_at: string;
};

type Props = {
    launchAt: string;
    timezone: string;
    updateUrl: string;
    previewUrl: string;
    subscribers: {
        data: Subscriber[];
        total: number;
        links: { url: string | null; label: string; active: boolean }[];
    };
};

export default function ComingSoon({ launchAt, timezone, updateUrl, previewUrl, subscribers }: Props) {
    const form = useForm({ launch_at: launchAt });

    return <AdminLayout title="Coming soon" subtitle="Manage the launch countdown and notification requests." active="/admin/coming-soon"
        headingAction={<a className="pm-admin-button" href={previewUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={16}/> Preview page</a>}>
        <form className="pm-admin-panel pm-event-editor" onSubmit={event => {
            event.preventDefault();
            if (!form.isDirty || form.processing) return;
            form.put(applicationUrl(updateUrl), { preserveScroll: true, onSuccess: page => {
                const saved = page.props.launchAt as string;
                form.setData('launch_at', saved);
                form.setDefaults({ launch_at: saved });
            }});
        }}>
            <div className="pm-admin-section-heading"><h2>Launch settings</h2><p>Set the date and time displayed on the coming soon page.</p></div>
            <a href={applicationUrl('/admin/public-pages/launch-content')} className="pm-admin-button pm-admin-button-quiet">Edit Coming Soon page sections</a>
            <fieldset className="pm-admin-field-grid" disabled={form.processing}>
                <div className="pm-admin-field">
                    <label htmlFor="launch-at">Launch date and time (Bangladesh time)</label>
                    <input id="launch-at" type="datetime-local" required value={form.data.launch_at}
                        aria-invalid={Boolean(form.errors.launch_at)} aria-describedby="launch-at-hint"
                        onChange={event => form.setData('launch_at', event.target.value)}/>
                    <small id="launch-at-hint" className="pm-admin-hint">Time zone: {timezone}. The countdown stops at zero; it does not change website routing.</small>
                    {form.errors.launch_at && <span className="pm-admin-error" role="alert">{form.errors.launch_at}</span>}
                </div>
            </fieldset>
            {form.recentlySuccessful && <p className="pm-admin-notice pm-admin-notice-success" role="status">Launch date and time saved.</p>}
            <div className="pm-event-editor-actions"><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={!form.isDirty || form.processing}><Save size={16}/>{form.processing ? 'Saving…' : 'Save changes'}</button></div>
        </form>
        <section className="pm-admin-panel pm-event-editor">
            <div className="pm-admin-list-heading"><h2>Launch notification requests</h2><span className="pm-admin-hint">{subscribers.total} total</span></div>
            <div className="pm-course-admin-table-scroll">
                <table className="pm-course-admin-table">
                    <thead><tr><th scope="col">Full name</th><th scope="col">Profession</th><th scope="col">Email address</th><th scope="col">Submitted (BDT)</th></tr></thead>
                    <tbody>{subscribers.data.map(item => <tr key={item.id}>
                        <td>{item.full_name}</td><td>{item.profession}</td><td>{item.email}</td>
                        <td>{new Date(item.created_at).toLocaleString('en-GB', { timeZone: timezone })}</td>
                    </tr>)}</tbody>
                </table>
            </div>
            {!subscribers.data.length && <p className="pm-admin-empty">No launch notification requests on this page.</p>}
            <LinkedPagination links={subscribers.links} label="Launch notification request pages"/>
        </section>
    </AdminLayout>;
}
