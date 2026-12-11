import { applicationUrl } from '@/lib/application-url';
import { useEffect, useState } from 'react';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { SignupButton, SignupField } from './SignupControls';

export type VerificationResult = { message?: string; verified?: boolean; expires_in?: number; resend_in?: number; development_code?: string; errors?: Record<string, string[]> };

export class VerificationError extends Error {
    constructor(message: string, public readonly field?: string) { super(message); }
}

export async function verificationRequest(url: string, values: Record<string, string | boolean> = {}): Promise<VerificationResult> {
    const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
    const response = await fetch(applicationUrl(url), {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': token },
        body: JSON.stringify(values),
    }).catch(() => { throw new Error('Unable to connect. Check your internet connection and try again.'); });
    const result = await response.json().catch(() => ({})) as VerificationResult;
    if (!response.ok) {
        if (response.status === 419) throw new Error('Your session expired. Refresh the page and try again.');
        if (response.status === 429) throw new Error('Too many attempts. Please wait and try again.');
        if (response.status === 503) throw new Error('Verification is temporarily unavailable. Please try again later.');
        if (response.status >= 500) throw new Error('Something went wrong. Please try again later.');
        const entry = Object.entries(result.errors ?? {})[0];
        throw new VerificationError(entry?.[1]?.[0] || result.message || 'Please try again.', entry?.[0]);
    }
    return result;
}

export function useVerificationClock() {
    const [deadline, setDeadline] = useState({ expires: 0, resend: 0 });
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        if (!deadline.expires) return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [deadline.expires]);
    return {
        start: (result: VerificationResult) => { const t = Date.now(); setNow(t); setDeadline({ expires: t + (result.expires_in ?? 900) * 1000, resend: t + (result.resend_in ?? 60) * 1000 }); },
        seconds: Math.max(0, Math.ceil((deadline.resend - now) / 1000)),
        minutes: Math.max(0, Math.ceil((deadline.expires - now) / 60000)),
    };
}

export function VerificationFields({ destination, destinationLabel = 'Verification code sent to', value, onChange, onEdit, onResend, seconds, minutes, busy, error, message }: {
    destination: string; destinationLabel?: string; value: string; onChange: (value: string) => void; onEdit: () => void; onResend: () => void;
    seconds: number; minutes: number; busy: boolean; error?: string; message?: string;
}) {
    return <>
        {message && <p className="signup-hint" role="status">{message}</p>}
        <div className="signup-contact-confirm"><div><strong>{destinationLabel}</strong><span>{destination}</span></div><SignupButton type="button" variant="link" disabled={busy} onClick={onEdit}>Change</SignupButton></div>
        <SignupField id="verification-code" label="Verification code" required error={error}>
            <InputOTP id="verification-code" aria-label="Six-digit verification code" aria-invalid={!!error} aria-describedby={error ? "verification-code-error" : undefined} maxLength={6} pattern="^[0-9]+$" inputMode="numeric" autoComplete="one-time-code" value={value} onChange={next => onChange(next.replace(/\D/g, ''))} disabled={busy} autoFocus containerClassName="signup-otp-container">
                <InputOTPGroup className="signup-otp-digits">{Array.from({ length: 6 }, (_, index) => <InputOTPSlot key={index} index={index} className="signup-otp-digit" />)}</InputOTPGroup>
            </InputOTP>
            <div className="signup-resend"><span>{minutes === 0 ? 'Code expired. Request a new code.' : ''}</span><SignupButton type="button" variant="link" disabled={busy || seconds > 0} onClick={onResend}>{seconds ? `Resend in ${seconds}s` : 'Resend code'}</SignupButton></div>
        </SignupField>
    </>;
}
