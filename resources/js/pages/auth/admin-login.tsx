import { applicationUrl } from '@/lib/application-url';
import { Head, Link, useForm } from '@inertiajs/react';
import { Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { HomeHeader } from '@/components/home/v2/HomeHeader';
import { FormField } from '@/components/pm/FormField';
import { ActionButton } from '@/components/pm/ActionButton';

/** Administrator login shares the member form design, not its authentication endpoint. */
export default function AdminLogin() {
    const [showPassword, setShowPassword] = useState(false);
    const form = useForm({ email: '', password: '' });

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (form.processing) return;
        form.post(applicationUrl('/admin/login'), { onFinish: () => form.reset('password') });
    };

    return <div className="pm-app pm-auth-shell pm-home-v2-shell pm-admin-login-shell">
        <Head title="Administrator sign in · PMwaypoint" />
        <HomeHeader brandOnly />
        <main className="pm-auth-main">
            <section className="pm-auth-card" aria-labelledby="pm-admin-login-title">
                <div className="pm-auth-intro">
                    <h1 id="pm-admin-login-title">Administrator sign in</h1>
                    <p>Sign in with your administrator account.</p>
                </div>
                <form onSubmit={submit}>
                    <FormField label="Email address" htmlFor="admin-email" error={form.errors.email}>
                        <input id="admin-email" type="email" autoComplete="username" autoFocus required value={form.data.email}
                            aria-invalid={Boolean(form.errors.email)} aria-describedby={form.errors.email ? 'admin-email-error' : undefined}
                            onChange={event => form.setData('email', event.target.value)} placeholder="admin@example.com" />
                    </FormField>
                    <FormField label="Password" htmlFor="admin-password" error={form.errors.password}>
                        <div className="pm-password-wrap">
                            <input id="admin-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required
                                value={form.data.password} onChange={event => form.setData('password', event.target.value)} placeholder="Your password"
                                aria-invalid={Boolean(form.errors.password)} aria-describedby={form.errors.password ? 'admin-password-error' : undefined} />
                            <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}
                                onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={20} /> : <Eye size={20} />}</button>
                        </div>
                    </FormField>
                    <ActionButton type="submit" className="pm-auth-submit" disabled={form.processing} forward>
                        {form.processing ? 'Signing in…' : 'Sign in to administration'}
                    </ActionButton>
                    <p className="pm-auth-note"><LockKeyhole size={16} aria-hidden="true" /> Protected administrator access.</p>
                    <p className="pm-auth-footnote">Not an administrator? <Link href={applicationUrl("/login")} className="pm-text-link">Member sign in</Link></p>
                </form>
            </section>
        </main>
    </div>;
}
