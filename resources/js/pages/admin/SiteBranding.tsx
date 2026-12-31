import { applicationUrl } from '@/lib/application-url';
import { useForm } from '@inertiajs/react';
import { type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { defaultBranding, type SiteBranding as Identity } from '@/components/pm/Brand';
import { ImageUploadField } from '@/components/pm/ImageUploadField';

type ArtworkSlot = 'login_artwork' | 'signup_artwork';
type BrandAsset = 'logo' | 'footer_logo' | 'favicon' | ArtworkSlot;
type BrandingForm = { revision: number } & Record<BrandAsset, File | null> & Record<`reset_${BrandAsset}`, boolean>;
const emptyForm = (revision: number): BrandingForm => ({
    revision, logo: null, footer_logo: null, favicon: null, login_artwork: null, signup_artwork: null,
    reset_logo: false, reset_footer_logo: false, reset_favicon: false, reset_login_artwork: false, reset_signup_artwork: false,
});
const authArtworkSlots: readonly { key: ArtworkSlot; label: string }[] = [
    {key: 'login_artwork', label: 'Login artwork'},
    {key: 'signup_artwork', label: 'Signup artwork'},
];

export default function SiteBranding({ identity }: { identity: Identity }) {
    const form = useForm<BrandingForm>(emptyForm(identity.revision));
    const dirty = Object.entries(form.data).some(([key, value]) => key !== 'revision' && Boolean(value));

    function save(event: FormEvent) {
        event.preventDefault();
        if (!dirty || form.processing) return;
        form.post(applicationUrl('/admin/branding'), { forceFormData: true, preserveScroll: true, onSuccess: page => {
            const updated = page.props.identity as Identity;
            const next = emptyForm(updated.revision);
            form.setData(next); form.setDefaults(next);
        }});
    }

    return <AdminLayout title="Site branding" subtitle="Manage the website logos, browser icon and sign-in artwork." active="/admin/branding">
        <form onSubmit={save} className="pm-admin-panel">
            <div className="pm-admin-section-heading"><h2>Global brand identity</h2><p>The footer can use its own artwork without changing the website logo.</p></div>
            {form.recentlySuccessful && <p className="pm-admin-notice pm-admin-notice-success" role="status">Site branding saved.</p>}
            {form.errors.revision && <p className="pm-admin-notice pm-admin-notice-error" role="alert">{form.errors.revision}</p>}
            <fieldset disabled={form.processing} className="pm-admin-field-grid pm-branding-upload-grid">
                <section className="pm-branding-card">
                    <ImageUploadField shrink imageKind="logo" id="branding-logo" label="Website logo" file={form.data.logo}
                        existingUrl={identity.logo_url} fallbackUrl={defaultBranding.logo_url} canRemoveExisting={identity.custom_logo}
                        removeExisting={form.data.reset_logo} onChange={(file, reset) => {
                            form.clearErrors('logo');
                            form.setData(data => ({ ...data, logo: file, reset_logo: reset }));
                        }} buttonClass="pm-admin-button pm-admin-button-quiet" disabled={form.processing} error={form.errors.logo}
                        acceptedTypes={['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']}
                        maxBytes={5 * 1024 * 1024} invalidFileMessage="Choose one PNG, JPEG, WebP or SVG image up to 5 MB."
                        hint="PNG, JPEG, WebP or SVG · Up to 5 MB · raster 32–4096 px per side. Drag and drop or choose a complete logo."
                        selectLabel="Choose logo" removeLabel="Restore default logo" undoLabel="Undo reset"/>
                </section>
                <section className="pm-branding-card pm-branding-footer-card">
                    <ImageUploadField shrink imageKind="logo" id="branding-footer-logo" label="Footer logo" file={form.data.footer_logo}
                        existingUrl={identity.footer_logo_url || identity.logo_url} fallbackUrl={identity.logo_url} canRemoveExisting={Boolean(identity.custom_footer_logo)}
                        removeExisting={form.data.reset_footer_logo} onChange={(file, reset) => {
                            form.clearErrors('footer_logo');
                            form.setData(data => ({ ...data, footer_logo: file, reset_footer_logo: reset }));
                        }} buttonClass="pm-admin-button pm-admin-button-quiet" disabled={form.processing} error={form.errors.footer_logo}
                        acceptedTypes={['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']}
                        maxBytes={5 * 1024 * 1024} invalidFileMessage="Choose one PNG, JPEG, WebP or SVG image up to 5 MB."
                        hint="PNG, JPEG, WebP or SVG · Up to 5 MB · raster 32–4096 px per side. Use light artwork on a transparent background."
                        selectLabel="Choose footer logo" removeLabel="Use website logo" undoLabel="Undo reset"/>
                    <p className="pm-admin-hint">{identity.custom_footer_logo && !form.data.reset_footer_logo ? 'Separate footer logo configured.' : 'Uses the website logo unless separate artwork is saved.'}</p>
                </section>
                <section className="pm-branding-card pm-branding-favicon-card">
                    <ImageUploadField imageKind="favicon" id="branding-favicon" label="Favicon" file={form.data.favicon}
                        existingUrl={identity.favicon_url} fallbackUrl={defaultBranding.favicon_url} canRemoveExisting={identity.custom_favicon}
                        removeExisting={form.data.reset_favicon} onChange={(file, reset) => {
                            form.clearErrors('favicon');
                            form.setData(data => ({ ...data, favicon: file, reset_favicon: reset }));
                        }} buttonClass="pm-admin-button pm-admin-button-quiet" disabled={form.processing} error={form.errors.favicon}
                        acceptedTypes={['image/png', 'image/svg+xml']} maxBytes={512 * 1024} invalidFileMessage="Choose one square PNG or SVG image up to 512 KB."
                        hint="Square PNG or SVG · PNG 32–1024 px · Up to 512 KB. Drag and drop or choose a favicon."
                        selectLabel="Choose favicon" removeLabel="Restore default favicon" undoLabel="Undo reset"/>
                </section>
            </fieldset>
            <div className="pm-admin-section-heading"><h2>Login &amp; signup artwork</h2><p>Choose the image beside each form on larger screens. Remove an image to restore the default illustration.</p></div>
            <fieldset disabled={form.processing} className="pm-admin-field-grid pm-branding-upload-grid" aria-label="Login and signup artwork">
                {authArtworkSlots.map(({key, label}) => {
                    const resetKey = `reset_${key}` as const;
                    const url = identity[`${key}_url`] || '';
                    return <section key={key} className="pm-branding-card"><ImageUploadField
                        shrink id={`branding-${key}`} label={label} file={form.data[key]} existingUrl={url}
                        removeExisting={form.data[resetKey]} onChange={(file, reset) => {
                            form.clearErrors(key);
                            form.setData(data => ({...data, [key]: file, [resetKey]: reset}));
                        }} buttonClass="pm-admin-button pm-admin-button-quiet" disabled={form.processing} error={form.errors[key]}
                        maxBytes={5 * 1024 * 1024} invalidFileMessage="Choose one PNG, JPEG or WebP image up to 5 MB."
                        hint="PNG, JPEG or WebP · Up to 5 MB · 32–4096 px per side. Recommended: 1280 × 800 px (16:10)."
                        selectLabel={`${url ? 'Replace' : 'Upload'} ${label.toLowerCase()}`} removeLabel="Restore default illustration" undoLabel="Undo reset"/>
                    </section>;
                })}
            </fieldset>
            <div className="pm-branding-actions"><button className="pm-admin-button pm-admin-button-primary" type="submit" disabled={!dirty || form.processing}><Save size={17}/>{form.processing ? 'Saving…' : 'Save branding'}</button></div>
        </form>
    </AdminLayout>;
}
