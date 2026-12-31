import { applicationUrl } from '@/lib/application-url';
import { Head, Link, useForm } from '@inertiajs/react';
import { SignupPassword } from '@/components/onboarding/SignupControls';
import { SignupPasswordRequirements, meetsPasswordRequirements } from '@/components/onboarding/SignupPasswordRequirements';
import { useEffect, useState } from 'react';
import { SignupButton, SignupField, SignupInput } from '@/components/onboarding/SignupControls';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { OnboardingLayout } from '@/layouts/pm/OnboardingLayout';

type Props = {
    name?: string;
    isGuest?: boolean;
    email?: string;
    emailVerified?: boolean;
    mobileRequired?: boolean;
    googleSignup?: boolean;
    personal?: {first_name?: string; last_name?: string; gender?: string; date_of_birth?: string; company?: string; profession?: string};
    professions?: string[];
    legalVersions?: {terms: string; privacy: string; terms_published: boolean; privacy_published: boolean; ready: boolean};
};
const otherProfession = 'Other';

export default function RegisterStep2({ name = '', isGuest = false, emailVerified = false, mobileRequired = false, googleSignup = false, personal, professions = [], legalVersions }: Props) {
    const savedProfession = personal?.profession ?? '';
    // "Other" opens a text field; without a managed list the text field is all there is.
    const [profession, setProfession] = useState(!professions.length || (savedProfession && !professions.includes(savedProfession)) ? otherProfession : savedProfession);
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [confirmationVisible, setConfirmationVisible] = useState(false);
    const form = useForm({
        name,
        first_name: personal?.first_name ?? name.split(/\s+/)[0] ?? '',
        last_name: personal?.last_name ?? name.split(/\s+/).slice(1).join(' '),
        gender: personal?.gender === 'Male' || personal?.gender === 'Female' ? personal.gender : '',
        date_of_birth: personal?.date_of_birth ?? '',
        company: personal?.company ?? '',
        profession: savedProfession,
        password: '',
        password_confirmation: '',
        legal_acceptance: false,
        terms_version: legalVersions?.terms ?? '',
        privacy_version: legalVersions?.privacy ?? '',
    });
    // Clear prior consent when a redirected validation response supplies newer versions.
    useEffect(() => {
        form.setData(data => data.terms_version === (legalVersions?.terms ?? '') && data.privacy_version === (legalVersions?.privacy ?? '')
            ? data : {...data, terms_version: legalVersions?.terms ?? '', privacy_version: legalVersions?.privacy ?? '', legal_acceptance: false});
    }, [legalVersions?.terms, legalVersions?.privacy]);
    const termsHref = legalVersions?.terms_published ? `/terms?version=${legalVersions.terms}` : '/terms';
    const privacyHref = legalVersions?.privacy_published ? `/privacy?version=${legalVersions.privacy}` : '/privacy';
    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        if (form.processing) return;
        form.clearErrors();
        const errors: Partial<Record<keyof typeof form.data, string>> = {};
        if (!form.data.first_name.trim()) errors.first_name = 'Enter your first name.';
        if (!form.data.last_name.trim()) errors.last_name = 'Enter your last name.';
        if (!['Male', 'Female'].includes(form.data.gender)) errors.gender = 'Select your gender.';
        if (!form.data.date_of_birth) errors.date_of_birth = 'Enter your date of birth.';
        else if (new Date(`${form.data.date_of_birth}T00:00:00`) > new Date()) errors.date_of_birth = 'Date of birth cannot be in the future.';
        if (!form.data.company.trim()) errors.company = 'Enter your company name.';
        if (!form.data.profession.trim()) errors.profession = profession === otherProfession ? 'Enter your profession.' : 'Select your profession.';
        if (isGuest && !googleSignup && !meetsPasswordRequirements(form.data.password, form.data.password_confirmation)) errors.password = 'Meet the password requirements and confirm your password.';
        if (isGuest && !form.data.legal_acceptance) errors.legal_acceptance = 'Accept the Terms and Privacy Policy to continue.';
        if (Object.keys(errors).length) { form.setError(errors); return; }
        form.transform((data) => ({ ...data, name: `${data.first_name.trim()} ${data.last_name.trim()}` }));
        form.post(applicationUrl('/join/step/2'));
    };
    return (
        <OnboardingLayout title="Create your account" subtitle={isGuest && googleSignup ? "Complete your profile and accept the Terms and Privacy Policy. You'll use Google to sign in." : "Complete your profile and set a secure password. You can add optional details later."} step={3} mobileRequired={mobileRequired} verified={emailVerified ? (mobileRequired ? "Email and mobile number verified" : "Email verified") : undefined}>
            <Head title="Create your account" />
            <form className="signup-form" onSubmit={submit} noValidate>
                <section aria-label="Personal information">
                    <h2 className="signup-section-title">Personal information</h2>
                    <div className="signup-fields-stack">
                        <SignupField id="signup-first" label="First name" required error={form.errors.first_name || form.errors.name}><SignupInput id="signup-first" invalid={!!(form.errors.first_name || form.errors.name)} aria-describedby={form.errors.first_name || form.errors.name ? "signup-first-error" : undefined} autoComplete="given-name" required maxLength={100} value={form.data.first_name} onChange={e => { form.setData('first_name', e.target.value); form.clearErrors('first_name'); }} placeholder="Enter first name"/></SignupField>
                        <SignupField id="signup-last" label="Last name" required error={form.errors.last_name}><SignupInput id="signup-last" invalid={!!form.errors.last_name} aria-describedby={form.errors.last_name ? "signup-last-error" : undefined} autoComplete="family-name" required maxLength={100} value={form.data.last_name} onChange={e => { form.setData('last_name', e.target.value); form.clearErrors('last_name'); }} placeholder="Enter last name"/></SignupField>
                        <SignupField id="signup-gender" label="Gender" required error={form.errors.gender}><PMDropdown id="signup-gender" required invalid={!!form.errors.gender} aria-describedby={form.errors.gender ? "signup-gender-error" : undefined} value={form.data.gender} onValueChange={value => { form.setData('gender', value); form.clearErrors('gender'); }} placeholder="Select gender" options={['Male','Female'].map(value => ({value,label:value}))}/></SignupField>
                        <SignupField id="signup-dob" label="Date of birth" required error={form.errors.date_of_birth}><SignupInput id="signup-dob" invalid={!!form.errors.date_of_birth} aria-describedby={form.errors.date_of_birth ? "signup-dob-error" : undefined} type="date" required min="1900-01-01" max={new Date().toISOString().slice(0, 10)} autoComplete="bday" value={form.data.date_of_birth} onChange={e => { form.setData('date_of_birth', e.target.value); form.clearErrors('date_of_birth'); }}/></SignupField>
                    </div>
                </section>
                <section aria-label="Work information">
                    <h2 className="signup-section-title">Work information</h2>
                    <div className="signup-fields-stack">
                        <SignupField id="signup-company" label="Company name" required hint="Studying or working for yourself? Enter your university or “Self-employed”." error={form.errors.company}><SignupInput id="signup-company" invalid={!!form.errors.company} aria-describedby={form.errors.company ? "signup-company-error signup-company-hint" : "signup-company-hint"} autoComplete="organization" required maxLength={160} value={form.data.company} onChange={e => { form.setData('company', e.target.value); form.clearErrors('company'); }} placeholder="Enter company name"/></SignupField>
                        {professions.length > 0 && <SignupField id="signup-profession" label="Profession" required error={profession === otherProfession ? undefined : form.errors.profession}><PMDropdown id="signup-profession" required invalid={profession !== otherProfession && !!form.errors.profession} aria-describedby={form.errors.profession ? "signup-profession-error" : undefined} value={profession} onValueChange={value => { setProfession(value); form.setData('profession', value === otherProfession ? '' : value); form.clearErrors('profession'); }} placeholder="Select profession" options={[...professions, otherProfession].map(value => ({value,label:value}))}/></SignupField>}
                        {profession === otherProfession && <SignupField id="signup-profession-other" label={professions.length ? "Your profession" : "Profession"} required error={form.errors.profession}><SignupInput id="signup-profession-other" invalid={!!form.errors.profession} aria-describedby={form.errors.profession ? "signup-profession-other-error" : undefined} autoComplete="organization-title" required maxLength={80} value={form.data.profession} onChange={e => { form.setData('profession', e.target.value); form.clearErrors('profession'); }} placeholder="Enter your profession"/></SignupField>}
                    </div>
                </section>
                {isGuest && googleSignup && <p className="signup-contact-confirm" role="status">Your Google email is verified. No new password is needed to continue.</p>}
                {isGuest && !googleSignup && <section className="signup-password-section" aria-label="Password fields">
                    <h2 className="signup-section-title">Account security</h2>
                    <div className="signup-fields-stack">
                        <SignupField id="signup-password" label="Password" required error={form.errors.password}>
                            <SignupPassword textToggle id="signup-password" name="password" autoComplete="new-password" required aria-describedby={form.errors.password ? "signup-password-error signup-password-rules" : "signup-password-rules"}
                                value={form.data.password} visible={passwordVisible} onToggle={() => setPasswordVisible(!passwordVisible)}
                                invalid={!!form.errors.password} onChange={event => { form.setData('password', event.target.value); form.clearErrors('password'); }} placeholder="Create a password" />
                        </SignupField>
                        <SignupField id="signup-password-confirm" label="Confirm password" required
                            error={form.errors.password_confirmation || (form.data.password_confirmation && form.data.password !== form.data.password_confirmation ? 'Passwords do not match.' : '')}>
                            <SignupPassword textToggle id="signup-password-confirm" name="password_confirmation" autoComplete="new-password" required aria-describedby={form.errors.password_confirmation ? "signup-password-confirm-error signup-password-rules" : "signup-password-rules"}
                                value={form.data.password_confirmation} visible={confirmationVisible} onToggle={() => setConfirmationVisible(!confirmationVisible)}
                                invalid={!!form.errors.password_confirmation || (form.data.password_confirmation.length > 0 && form.data.password !== form.data.password_confirmation)}
                                onChange={event => { form.setData('password_confirmation', event.target.value); form.clearErrors('password_confirmation'); }} placeholder="Confirm password" />
                        </SignupField>
                    </div>
                    <SignupPasswordRequirements prototype password={form.data.password} confirmation={form.data.password_confirmation}/>
                </section>}
                {isGuest && <div className="signup-legal">
                    <label className="signup-legal-label">
                        <input type="checkbox" checked={form.data.legal_acceptance} onChange={event => { form.setData('legal_acceptance', event.target.checked); form.clearErrors('legal_acceptance'); }} required aria-invalid={!!form.errors.legal_acceptance} aria-describedby={form.errors.legal_acceptance ? 'signup-legal-error' : undefined}/>
                        <span>I agree to the <a href={applicationUrl(termsHref)} target="_blank" rel="noopener noreferrer">Terms</a> and <a href={applicationUrl(privacyHref)} target="_blank" rel="noopener noreferrer">Privacy Policy</a>.</span>
                    </label>
                    {form.errors.legal_acceptance && <p id="signup-legal-error" role="alert" className="signup-error">{form.errors.legal_acceptance}</p>}
                </div>}
                {Object.entries(form.errors).filter(([key]) => !['first_name', 'last_name', 'name', 'gender', 'date_of_birth', 'company', 'profession', 'password', 'password_confirmation', 'legal_acceptance'].includes(key)).map(([key, message]) => <p key={key} className="signup-error" role="alert">{message}</p>)}
                <div className="signup-step-actions">
                    {isGuest && <Link href={applicationUrl(mobileRequired ? "/join/mobile?change=1" : "/register")} className="signup-button signup-button--outline">← Back</Link>}
                    <SignupButton type="submit" forward className="signup-button--full" disabled={form.processing}>{form.processing ? 'Saving...' : isGuest ? 'Create account & continue' : 'Save profile & continue'}</SignupButton>

                </div>
            </form>
        </OnboardingLayout>
    );
}
