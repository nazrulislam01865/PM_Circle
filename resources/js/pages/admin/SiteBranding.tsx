import { useForm } from '@inertiajs/react';
import { type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { defaultBranding, type SiteBranding as Identity } from '@/components/pm/Brand';
import { ImageUploadField } from '@/components/pm/ImageUploadField';

export default function SiteBranding({ identity }: { identity: Identity }) {
    const form = useForm<{ revision: number; logo: File | null; favicon: File | null; reset_logo: boolean; reset_favicon: boolean }>({
        revision: identity.revision, logo: null, favicon: null, reset_logo: false, reset_favicon: false,
    });
    const dirty = form.data.logo !== null || form.data.favicon !== null || form.data.reset_logo || form.data.reset_favicon;

    function save(event: FormEvent) {
        event.preventDefault();
        if (!dirty || form.processing) return;
        form.post('/admin/branding', { forceFormData: true, preserveScroll: true, onSuccess: page => {
            const updated = page.props.identity as Identity;
            const next = { revision: updated.revision, logo: null, favicon: null, reset_logo: false, reset_favicon: false };
            form.setData(next); form.setDefaults(next);
        }});
    }

    return <AdminLayout title="Site branding" subtitle="Manage the logo and browser icon across PMWaypoint." active="/admin/branding">
        <form onSubmit={save} className="pm-admin-panel">
            <div className="pm-admin-section-heading"><h2>Global brand identity</h2><p>Changes apply to public, member, and administration pages.</p></div>
            {form.recentlySuccessful && <p className="pm-admin-notice pm-admin-notice-success" role="status">Site branding saved.</p>}
            {form.errors.revision && <p className="pm-admin-notice pm-admin-notice-error" role="alert">{form.errors.revision}</p>}
            <fieldset disabled={form.processing} className="pm-admin-field-grid pm-branding-upload-grid">
                <section className="pm-branding-card">
                    <ImageUploadField imageKind="logo" id="branding-logo" label="Website logo" file={form.data.logo}
                        existingUrl={identity.logo_url} fallbackUrl={defaultBranding.logo_url} canRemoveExisting={identity.custom_logo}
                        removeExisting={form.data.reset_logo} onChange={(file, reset) => {
                            form.clearErrors('logo');
                            form.setData(data => ({ ...data, logo: file, reset_logo: reset }));
                        }} buttonClass="pm-admin-button pm-admin-button-quiet" disabled={form.processing} error={form.errors.logo}
                        maxBytes={2 * 1024 * 1024} invalidFileMessage="Choose one PNG, JPEG or WebP image up to 2 MB."
                        hint="PNG, JPEG or WebP · Up to 2 MB · 32–2048 px per side. Drag and drop or choose a complete logo."
                        selectLabel="Choose logo" removeLabel="Restore default logo" undoLabel="Undo reset"/>
                </section>
                <section className="pm-branding-card pm-branding-favicon-card">
                    <ImageUploadField imageKind="favicon" id="branding-favicon" label="Favicon" file={form.data.favicon}
                        existingUrl={identity.favicon_url} fallbackUrl={defaultBranding.favicon_url} canRemoveExisting={identity.custom_favicon}
                        removeExisting={form.data.reset_favicon} onChange={(file, reset) => {
                            form.clearErrors('favicon');
                            form.setData(data => ({ ...data, favicon: file, reset_favicon: reset }));
                        }} buttonClass="pm-admin-button pm-admin-button-quiet" disabled={form.processing} error={form.errors.favicon}
                        acceptedTypes={['image/png']} maxBytes={512 * 1024} invalidFileMessage="Choose one PNG image up to 512 KB."
                        hint="Square PNG · 32–512 px · Up to 512 KB. Drag and drop or choose a favicon."
                        selectLabel="Choose favicon" removeLabel="Restore default favicon" undoLabel="Undo reset"/>
                </section>
            </fieldset>
            <div className="pm-branding-actions"><button className="pm-admin-button pm-admin-button-primary" type="submit" disabled={!dirty || form.processing}><Save size={17}/>{form.processing ? 'Saving…' : 'Save branding'}</button></div>
        </form>
    </AdminLayout>;
}
