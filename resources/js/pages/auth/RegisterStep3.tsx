import { applicationUrl } from '@/lib/application-url';
import { Head, Link, useForm } from '@inertiajs/react';
import { LockKeyhole } from 'lucide-react';
import { SignupButton } from '@/components/onboarding/SignupControls';
import { formatAmount, SignupDurationTable, SignupPlanCard, type Plan, type PlanPreview } from '@/components/onboarding/SignupPlanCard';
import { OnboardingLayout } from '@/layouts/pm/OnboardingLayout';

type Props = { plans: Plan[]; previewPlans?: PlanPreview[]; temporaryAccessEnabled: boolean; mobileRequired?: boolean };

export default function RegisterStep3({ plans, previewPlans = [], temporaryAccessEnabled, mobileRequired = false }: Props) {
    const available = plans.filter((plan) => plan.prices.length > 0);
    const initialPlan = available.find((plan) => plan.code === 'plus') ?? available[0];
    const initialMonths = initialPlan?.prices.find((price) => price.months === 1)?.months ?? initialPlan?.prices[0]?.months ?? 1;
    const form = useForm({ plan: initialPlan?.code ?? '', months: initialMonths });
    const currentPlan = available.find((plan) => plan.code === form.data.plan);
    const currentPrice = currentPlan?.prices.find((price) => price.months === form.data.months);

    const selectPlan = (plan: Plan) => {
        const months = plan.prices.find((price) => price.months === 1)?.months ?? plan.prices[0].months;
        form.setData({ plan: plan.code, months });
    };
    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        if (form.processing || !currentPrice) return;
        form.post(applicationUrl('/join/step/3'));
    };

    return (
        <OnboardingLayout step={4} mobileRequired={mobileRequired} verified="Account created · Free access available" title="Choose your plan." subtitle={previewPlans.length ? "Start with Free. Other published plans are shown for preview." : "Start free. Upgrade anytime."}>
            <Head title="Choose your plan" />
            <form className="signup-form" onSubmit={submit}>
                {available.length ? available.map((plan) => (
                    <SignupPlanCard key={plan.code} plan={plan} selected={form.data.plan === plan.code} onSelect={() => selectPlan(plan)}>
                        {plan.code !== 'free' && plan.prices.length > 0 && (
                            <>
                                <SignupDurationTable complimentary={temporaryAccessEnabled} prices={[...plan.prices].sort((a, b) => a.months - b.months)}
                                    selectedMonths={form.data.months} onChange={(months) => form.setData('months', months)} />
                                <p className="signup-duration-note">{temporaryAccessEnabled ? 'Your selected duration determines your access validity. No payment or automatic renewal.' : 'Longer plans are paid upfront. Cancel renewal at any time.'}</p>
                            </>
                        )}
                    </SignupPlanCard>
                )) : <p role="alert" className="signup-error">Membership plans are currently unavailable. Please try again later.</p>}
                {previewPlans.filter(plan => !available.some(availablePlan => availablePlan.code === plan.code)).map(plan => (
                    <SignupPlanCard key={plan.code} plan={{...plan, prices:[]}} preview selected={false} onSelect={() => {}} />
                ))}
                <div style={{ textAlign: 'center' }}><Link href={applicationUrl("/pricing")} className="signup-link" target="_blank" rel="noreferrer">Compare all features</Link></div>
                {currentPlan && currentPrice && (
                    <div className="signup-plan-summary">
                        <span>{currentPlan.name}{form.data.plan !== 'free' && ` · ${form.data.months} ${form.data.months === 1 ? 'month' : 'months'}`}</span>
                        <span>{temporaryAccessEnabled && form.data.plan !== 'free' ? 'Due today: ৳0 (complimentary)' : `Due today: ${formatAmount(currentPrice.amount_minor, currentPrice.currency)}`}</span>
                    </div>
                )}
                {form.errors.plan && <p className="signup-error" role="alert">{form.errors.plan}</p>}
                {form.errors.months && <p className="signup-error" role="alert">{form.errors.months}</p>}
                <div className="signup-plan-footer">
                    <SignupButton type="submit" forward disabled={!currentPrice || form.processing}>
                        {form.processing ? 'Processing...' : form.data.plan === 'free' ? 'Start with Free' : temporaryAccessEnabled ? 'Activate membership' : 'Continue to payment'}
                    </SignupButton>
                    {form.data.plan !== 'free' && available.some((plan) => plan.code === 'free') && (
                        <SignupButton type="button" variant="link" disabled={form.processing} onClick={() => { const free = available.find(plan => plan.code === 'free'); if (!free || form.processing) return; const months = free.prices[0].months; form.setData({plan: 'free', months}); form.transform(() => ({plan: 'free', months})); form.post(applicationUrl('/join/step/3'), {onFinish: () => form.transform(data => data)}); }}>Start with Free instead</SignupButton>
                    )}
                    <Link className="signup-link" href={applicationUrl("/join/step/2")}>Back</Link>
                    {!temporaryAccessEnabled && form.data.plan !== 'free' && <p className="signup-payment-note"><LockKeyhole aria-hidden="true" />Review payment details before subscribing.</p>}
                </div>
            </form>
        </OnboardingLayout>
    );
}
