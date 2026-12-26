import { applicationUrl } from '@/lib/application-url';
import { Head, Link, usePage } from '@inertiajs/react';
import { PricingComparisonContent, type PricingContent } from '@/components/billing/PricingComparisonContent';
import type { PlanPreview } from '@/components/onboarding/SignupPlanCard';
import type { Plan } from '@/components/billing/PlanCard';
import { PublicLayout } from '@/layouts/pm/PublicLayout';

export default function Pricing({ plans, content, previewPlans = [] }: { plans: Plan[]; content: PricingContent; previewPlans?: PlanPreview[] }) {
    const { auth } = usePage<{ auth: { user: { onboarding_step: number; is_admin?: boolean } | null } }>().props;
    const signedIn = Boolean(auth?.user && !auth.user.is_admin);
    // Existing account/checkout routes: no client-side checkout is fabricated by this page.
    const chooseHref = auth?.user?.is_admin ? '/admin' : !signedIn ? '/register' : (auth.user?.onboarding_step ?? 0) < 3 ? '/join/step/3' : '/membership?view=plans';

    return <PublicLayout active="/pricing" pricingPrototype guideLayout banner={{title: content.banner.title, currentLabel: content.banner.currentLabel, description: content.banner.description}}>
        <Head title={plans.some(plan => plan.code !== 'free') ? content.banner.metaTitle : content.banner.currentLabel} />
        <PricingComparisonContent plans={plans} content={content} previewPlans={previewPlans} renderAction={code => <Link
            className={`pm-button ${code === 'plus' ? '' : 'pm-button-outline'} pm-button-sm`}
            href={applicationUrl(chooseHref)}
        >{auth?.user?.is_admin ? content.actions.adminLabel : code === 'free' ? (signedIn ? content.actions.freeMember : content.actions.freeGuest) : code === 'plus' ? content.actions.plusLabel : code === 'pro' ? content.actions.proLabel : `View ${plans.find(plan=>plan.code===code)?.name ?? 'plan'}`}</Link>} />
    </PublicLayout>;
}
