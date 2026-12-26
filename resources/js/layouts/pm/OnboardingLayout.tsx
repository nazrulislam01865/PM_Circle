import type { ReactNode } from 'react';
import { Mail, Smartphone, UserRound, LockKeyhole, ShieldCheck, Check, type LucideIcon } from 'lucide-react';
import { AuthPageFrame } from '@/layouts/pm/AuthPageFrame';

export function AuthIntro({ title, subtitle, icon: Icon, success = false }: { title: string; subtitle?: string; icon?: LucideIcon; success?: boolean }) {
    return <div className="signup-intro">
        {Icon && <span className={`signup-step-icon${success ? ' is-success' : ''}`}><Icon aria-hidden="true" size={24} strokeWidth={1.8}/></span>}
        <h1>{title}</h1>{subtitle && <p>{subtitle}</p>}
    </div>;
}

export function OnboardingLayout({ children, step, title, subtitle, mobileRequired = false, verified, icon, success = false }: {
    children: ReactNode; step?: 1 | 2 | 3 | 4; title: string; subtitle?: string; mobileRequired?: boolean; verified?: string; icon?: LucideIcon; success?: boolean;
}) {
    const stages = mobileRequired ? ['Email', 'Mobile', 'Account', 'Membership'] : ['Email', 'Account', 'Membership'];
    const current = step === undefined ? undefined : mobileRequired ? step : step === 1 ? 1 : step - 1;
    const stageNames = ['Email verification', 'Mobile verification', 'Create your account', 'Choose your plan'];
    const icons = [Mail, Smartphone, UserRound, undefined];
    const Icon = icon ?? (step ? icons[step - 1] : success ? Check : LockKeyhole);
    return <AuthPageFrame artworkSlot="signup" className={`pm-signup signup-step-${step ?? 1}${success ? ' signup-complete' : ''}`} headerPrompt="Already a member?" headerLinkHref="/login" headerLinkLabel="Log in">
        <section className="pm-auth-card signup-card" aria-label={title}>
            {step && current && <div className="signup-stepper" aria-label={`Step ${current} of ${stages.length}`}>
                <div className="signup-progress-meta"><strong>{stageNames[step - 1]}</strong><span>Step {current} of {stages.length}</span></div>
                <div className="signup-step-bars" aria-hidden="true">{stages.map((label, index) => <span key={label} className={index < current ? 'is-active' : ''}/>)}</div>
                <div className="signup-stage-labels" style={{ gridTemplateColumns: `repeat(${stages.length},minmax(0,1fr))` }}>{stages.map((label, index) => <span key={label} aria-current={index + 1 === current ? 'step' : undefined}>{label}</span>)}</div>
            </div>}
            {verified && <p className="signup-verified-inline"><Check size={15} aria-hidden="true"/>{verified}</p>}
            <AuthIntro title={title} subtitle={subtitle} icon={Icon} success={success}/>
            {children}
        </section>
    </AuthPageFrame>;
}
export { ShieldCheck };
