import { applicationUrl } from '@/lib/application-url';
import { Head, Link, useForm } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import { GoogleAuthOption } from '@/components/onboarding/GoogleAuthOption';
import { SignupButton, SignupField, SignupInput } from '@/components/onboarding/SignupControls';
import { VerificationFields, verificationRequest, useVerificationClock } from '@/components/onboarding/VerificationFields';
import { OnboardingLayout } from '@/layouts/pm/OnboardingLayout';

type SignupMode = 'email' | 'fixed' | 'off';
export default function RegisterStep1({ signupVerificationMode = 'email', mobileRequired = false, googleAuthEnabled = false, googleAuthError }: { signupVerificationMode?: SignupMode; mobileRequired?: boolean; googleAuthEnabled?: boolean; googleAuthError?: string | null }) {
    const codeRequired = signupVerificationMode !== 'off';
    const form = useForm({ email: '' });
    const [codeSent, setCodeSent] = useState(false);
    const [code, setCode] = useState('');
    const [verified, setVerified] = useState(false);
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState('');
    const [error, setError] = useState('');
    const clock = useVerificationClock();
    async function sendCode() {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.data.email.trim())) { setError('Enter a valid email address.'); return; }
        setBusy(true); setError(''); setFeedback('');
        try {
            const result = await verificationRequest('/api/auth/send-verification-code', { email: form.data.email.trim() });
            setCodeSent(true); setCode(''); clock.start(result);
            setFeedback(result.development_code ? `${result.message} Local test code: ${result.development_code}` : (result.message || 'Check your inbox for instructions to continue.'));
        } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to send verification code.'); }
        finally { setBusy(false); }
    }
    async function submit(event: FormEvent) {
        event.preventDefault(); if (busy || form.processing) return;
        if (!codeRequired || verified) { form.post(applicationUrl('/join/email')); return; }
        if (!codeSent) { await sendCode(); return; }
        if (!/^\d{6}$/.test(code)) { setError('Enter the six-digit verification code.'); return; }
        setBusy(true); setError('');
        try {
            const result = await verificationRequest('/api/auth/verify-code', { email: form.data.email.trim(), code });
            if (!result.verified) throw new Error('Unable to verify your email.');
            setVerified(true); form.post(applicationUrl('/join/email'));
        } catch (reason) { setError(reason instanceof Error ? reason.message : 'Invalid verification code.'); }
        finally { setBusy(false); }
    }
    return <OnboardingLayout step={1} mobileRequired={mobileRequired} title={codeRequired ? 'Verify your email' : 'Enter your email'} subtitle="Enter your email address to get started.">
        <Head title="Verify your email"/>
        {googleAuthError && <p className="signup-error-alert" role="alert">{googleAuthError}</p>}
        <form className="signup-form" onSubmit={submit}>
            {codeRequired && codeSent && !verified ? <VerificationFields destination={form.data.email} destinationLabel={signupVerificationMode === 'email' ? 'Check your inbox at' : undefined} value={code} onChange={value => { setCode(value); setError(''); }} onEdit={() => { setCodeSent(false); setCode(''); setError(''); setFeedback(''); }} onResend={() => void sendCode()} busy={busy || form.processing} minutes={clock.minutes} seconds={clock.seconds} error={error} message={feedback}/> : <SignupField id="signup-email" label="Email address" required error={form.errors.email || error} hint={codeRequired ? 'New accounts require email verification. Already registered? Log in instead.' : undefined}>
                <SignupInput id="signup-email" type="email" autoComplete="email" required placeholder="you@example.com" value={form.data.email} disabled={busy || form.processing} invalid={!!form.errors.email || !!error} aria-describedby={form.errors.email || error ? "signup-email-error" : undefined} onChange={event => { form.setData('email', event.target.value); setVerified(false); setError(''); form.clearErrors(); }}/>
            </SignupField>}
            {codeSent && !verified && form.errors.email && <p role="alert" className="signup-error">{form.errors.email}</p>}
            <SignupButton type="submit" forward disabled={busy || form.processing || (codeSent && !verified && (code.length !== 6 || !clock.minutes))} className="signup-button--full">{busy || form.processing ? 'Continuing...' : !codeRequired || verified ? 'Continue' : codeSent ? 'Verify and continue' : 'Send verification code'}</SignupButton>
            {!codeSent && !verified && <GoogleAuthOption enabled={googleAuthEnabled} intent="register" disabled={busy || form.processing}/>}
            <p className="signup-footline">Already have an account? <Link className="signup-link" href={applicationUrl("/login")}>Log in</Link></p>
        </form>
    </OnboardingLayout>;
}
