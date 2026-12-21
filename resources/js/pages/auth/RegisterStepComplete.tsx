import { applicationUrl } from '@/lib/application-url';
import { Head, Link } from '@inertiajs/react';
import { OnboardingLayout } from '@/layouts/pm/OnboardingLayout';

export default function RegisterStepComplete({ name, plan, emailVerified, mobileVerified }: { name: string; plan: string; emailVerified: boolean; mobileVerified: boolean }) {
    return <OnboardingLayout title="Welcome to PMwaypoint!" subtitle={`Your registration is complete, ${name}.`} success>
        <Head title="Registration complete"/>
        <div className="signup-form signup-success-content">
            <p className="signup-hint">You can complete any optional profile information later.</p>
            <div className="signup-success-summary">{emailVerified && <strong>✓ Email verified</strong>}{mobileVerified && <strong>✓ Mobile verified</strong>}<strong>✓ Basic profile completed</strong><span>{plan} membership selected</span></div>
            <Link className="btn" href={applicationUrl("/settings/profile/setup")}>Personalize my profile</Link><Link className="link" href={applicationUrl("/dashboard?growth=overview")}>Skip for now · Open My Growth</Link>
        </div>
    </OnboardingLayout>;
}
