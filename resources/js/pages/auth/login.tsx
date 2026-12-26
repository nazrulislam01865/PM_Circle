import { applicationUrl } from '@/lib/application-url';
import { Head, Link, useForm } from '@inertiajs/react';
import { AlertCircle, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { AuthPageFrame } from '@/layouts/pm/AuthPageFrame';
import { AuthIntro } from '@/layouts/pm/OnboardingLayout';
import { GoogleAuthOption } from '@/components/onboarding/GoogleAuthOption';
import { SignupButton, SignupField, SignupInput, SignupPassword } from '@/components/onboarding/SignupControls';
import { VerificationFields, VerificationError, verificationRequest, useVerificationClock } from '@/components/onboarding/VerificationFields';

export default function Login({ status, canResetPassword, googleAuthEnabled = false, googleAuthError }: { status?: string; canResetPassword: boolean; googleAuthEnabled?: boolean; googleAuthError?: string | null }) {
    const [mode, setMode] = useState<'password' | 'otp'>('password');
    const [visible, setVisible] = useState(false);
    const [challenge, setChallenge] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const clock = useVerificationClock();
    const form = useForm({ email: '', password: '', remember: false });
    const verification = useForm({ code: '' });
    const blocked = busy || form.processing || verification.processing;
    function changeMode(value: 'password' | 'otp') {
        if (blocked || mode === value) return;
        form.reset('password');
        form.clearErrors();
        setVisible(false);
        setError('');
        setMode(value);
    }
    async function start(event: React.FormEvent) {
        event.preventDefault(); if (blocked) return;
        setError(''); form.clearErrors();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.data.email.trim())) { form.setError('email', 'Enter a valid email address.'); return; }
        if (mode === 'password' && !form.data.password) { form.setError('password', 'Enter your password.'); return; }
        if (mode === 'password') {
            form.post(applicationUrl('/login'), { onFinish: () => { form.reset('password'); setVisible(false); } });
            return;
        }
        setBusy(true); setError('');
        try {
            const result = await verificationRequest('/api/auth/login-code', { email: form.data.email.trim(), mode: 'otp', remember: form.data.remember });
            clock.start(result); setMessage(result.message ?? ''); setChallenge(true); verification.reset();
        } catch (reason) {
            if (reason instanceof VerificationError && (reason.field === 'email' || reason.field === 'password')) form.setError(reason.field, reason.message);
            else setError(reason instanceof Error ? reason.message : 'Unable to start login. Please try again.');
        }
        finally { form.reset('password'); setVisible(false); setBusy(false); }
    }
    async function resend() {
        setBusy(true); setError(''); verification.clearErrors();
        try { const result = await verificationRequest('/api/auth/login-code/resend'); clock.start(result); verification.reset(); setMessage(result.message ?? ''); }
        catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to resend code.'); }
        finally { setBusy(false); }
    }
    async function edit() {
        setBusy(true); setError('');
        try { await verificationRequest('/api/auth/login-code/cancel'); setChallenge(false); verification.reset(); verification.clearErrors(); setMessage(''); }
        catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to restart login.'); }
        finally { setBusy(false); }
    }
    return <AuthPageFrame artworkSlot="login" className="pm-signup pm-login-v8" headerPrompt="Already a member?" headerLinkHref="/login" headerLinkLabel="Log in">
        <Head title="Log in"/>
        <section className="pm-auth-card signup-card">
            <AuthIntro title={challenge ? 'Verify your login' : 'Welcome back'} subtitle={challenge ? 'Enter the six-digit code to sign in securely.' : 'Log in to your PMwaypoint account.'} icon={challenge ? ShieldCheck : LockKeyhole}/>
            {status && <p className="signup-verified-inline" role="status">{status}</p>}
            {googleAuthError && <div className="signup-error-alert" role="alert"><AlertCircle aria-hidden="true"/><span>{googleAuthError}</span></div>}
            {challenge ? <form className="signup-form" onSubmit={event => { event.preventDefault(); if (!blocked && verification.data.code.length === 6) verification.post(applicationUrl('/login/verify-code'), { onError: () => verification.reset('code') }); }}>
                <VerificationFields destination={form.data.email} destinationLabel="Email address" value={verification.data.code} onChange={code => { verification.setData('code', code); verification.clearErrors(); setError(''); }} onEdit={() => void edit()} onResend={() => void resend()} seconds={clock.seconds} minutes={clock.minutes} busy={blocked} error={error || verification.errors.code} message={message}/>
                <div className="signup-step-actions"><SignupButton type="button" variant="outline" disabled={blocked} onClick={() => void edit()}>Back</SignupButton><SignupButton type="submit" forward disabled={blocked || verification.data.code.length !== 6 || !clock.minutes}>{verification.processing ? 'Verifying...' : 'Verify & log in'}</SignupButton></div>
            </form> : <>
                <div className="signup-login-switch" role="group" aria-label="Login method">
                    {(['password', 'otp'] as const).map(value => <button key={value} type="button" aria-pressed={mode === value} disabled={blocked} onClick={() => changeMode(value)}>{value === 'password' ? 'Password' : 'Login with OTP'}</button>)}
                </div>
                <form className="signup-form signup-login-form" onSubmit={start} noValidate>
                    <SignupField id="email" label="Email address" required error={form.errors.email}><SignupInput id="email" name="email" invalid={!!form.errors.email} aria-describedby={form.errors.email ? "email-error" : undefined} type="email" autoComplete="username" value={form.data.email} onChange={event => { form.setData('email', event.target.value); form.clearErrors('email'); setError(''); }} required placeholder="you@example.com" disabled={blocked}/></SignupField>
                    <div className="signup-login-password" hidden={mode !== 'password'}><SignupField id="password" label="Password" required error={form.errors.password}><SignupPassword textToggle id="password" name="password" invalid={!!form.errors.password} aria-describedby={form.errors.password ? "password-error" : undefined} autoComplete="current-password" required={mode === 'password'} value={form.data.password} onChange={event => { form.setData('password', event.target.value); form.clearErrors('password'); setError(''); }} visible={mode === 'password' && visible} onToggle={() => setVisible(!visible)} placeholder="Enter your password" disabled={blocked || mode !== 'password'}/></SignupField></div>
                    <div className="signup-login-utilities"><label className="flex items-center gap-2 text-sm text-muted-foreground"><input type="checkbox" checked={form.data.remember} onChange={event => form.setData('remember', event.target.checked)}/> Remember me</label>{canResetPassword && <Link href={applicationUrl("/forgot-password")} className="signup-link">Forgot password?</Link>}</div>
                    {error && <div className="signup-error-alert" role="alert"><AlertCircle aria-hidden="true"/><span>{error}</span></div>}
                    <SignupButton type="submit" forward disabled={blocked} className="signup-button--full">{blocked ? 'Continuing...' : mode === 'password' ? 'Log in' : 'Send login code'}</SignupButton>
                    <GoogleAuthOption enabled={googleAuthEnabled} intent="login" disabled={blocked}/>
                    <p className="signup-footline">New to PMwaypoint? <Link href={applicationUrl("/register")} className="signup-link">Create an account</Link></p>
                </form>
            </>}
        </section>
    </AuthPageFrame>;
}
