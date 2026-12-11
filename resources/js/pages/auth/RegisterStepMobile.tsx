import { applicationUrl } from '@/lib/application-url';
import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import { SignupButton, SignupField, SignupInput } from '@/components/onboarding/SignupControls';
import { VerificationFields, verificationRequest, useVerificationClock } from '@/components/onboarding/VerificationFields';
import { OnboardingLayout } from '@/layouts/pm/OnboardingLayout';

export default function RegisterStepMobile() {
    const [phone, setPhone] = useState('');
    const [destination, setDestination] = useState('');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const clock = useVerificationClock();
    async function send() {
        const digits = phone.trim().replace(/[\s-]/g, '');
        const number = '+880' + digits.replace(/^(?:\+880|880|0)/, '');
        if (!/^\+8801[3-9]\d{8}$/.test(number)) { setError('Enter a valid Bangladesh mobile number, e.g. 01712345678.'); return; }
        setBusy(true); setError('');
        try { const result = await verificationRequest('/api/auth/mobile-code', { phone: number }); setDestination(number); setCode(''); clock.start(result); }
        catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to send code.'); }
        finally { setBusy(false); }
    }
    async function submit(event: React.FormEvent) {
        event.preventDefault(); if (busy) return;
        if (!destination) { await send(); return; }
        setBusy(true); setError('');
        try { const result = await verificationRequest('/api/auth/mobile-code/verify', { code }); if (!result.verified) throw new Error('Unable to verify code.'); router.visit(applicationUrl('/join/step/2'), { onFinish: () => setBusy(false) }); }
        catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to verify code.'); setBusy(false); }
    }
    return <OnboardingLayout step={2} mobileRequired title="Verify your mobile number" subtitle="One more security check to protect your account." verified="Email verified">
        <Head title="Verify your mobile number"/>
        <form className="signup-form" onSubmit={submit}>
            {destination ? <VerificationFields destination={destination} value={code} onChange={value => { setCode(value); setError(''); }} onEdit={() => { setDestination(''); setCode(''); setError(''); }} onResend={() => void send()} seconds={clock.seconds} minutes={clock.minutes} busy={busy} error={error}/> : <SignupField id="signup-mobile" label="Mobile number" required error={error}>
                <div className="signup-phone-row"><span className="signup-phone-prefix" aria-label="Bangladesh calling code">BD +880</span><SignupInput id="signup-mobile" type="tel" autoComplete="tel-national" placeholder="1XXXXXXXXX" value={phone} onChange={event => { setPhone(event.target.value); setError(''); }} required disabled={busy} invalid={!!error} aria-describedby={error ? "signup-mobile-error" : undefined}/></div>
            </SignupField>}
            <div className="signup-step-actions"><Link className="signup-button signup-button--outline" href={applicationUrl("/register")}>← Back</Link><SignupButton type="submit" forward disabled={busy || (!!destination && (code.length !== 6 || !clock.minutes))}>{busy ? 'Continuing...' : destination ? 'Verify and continue' : 'Send verification code'}</SignupButton></div>
        </form>
    </OnboardingLayout>;
}
