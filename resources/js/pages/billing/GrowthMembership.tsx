import { applicationUrl } from '@/lib/application-url';
import defaultCopy from '@/data/growth-membership-public.json';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { AppLink, billingPath, catalogMoney, LaunchCard, LaunchPage, plansPath } from '@/components/billing/LaunchPanels';
import type { Plan } from '@/components/billing/PlanCard';
import type { PricingContent, PricingPlanCode } from '@/components/billing/PricingComparisonContent';

type PlanIconField = 'freeIcon' | 'plusIcon' | 'proIcon';
type GrowthPlanCopy = Omit<typeof defaultCopy, 'growth-tiers'> & {
    'growth-tiers': Omit<typeof defaultCopy['growth-tiers'], PlanIconField> & Record<PlanIconField, string | null>;
};

const groups = ['community', 'learning', 'exams', 'career', 'ai-support'] as const;
function knownPlan(plan: Plan): plan is Plan & { code: PricingPlanCode } {
    return ['free', 'plus', 'pro'].includes(plan.code);
}
export default function GrowthMembership({ plans, content, currentPlanCode, guest = false }: {
    plans: Plan[];
    content: PricingContent & Partial<GrowthPlanCopy>;
    currentPlanCode?: string;
    guest?: boolean;
}) {
    const { available } = usePageVisibility();
    const tiers = plans.filter(knownPlan);
    const banner = content['growth-banner'] ?? defaultCopy['growth-banner'];
    const tierCopy = content['growth-tiers'] ?? defaultCopy['growth-tiers'];
    const comparison = content['growth-comparison'] ?? defaultCopy['growth-comparison'];
    const links = content['growth-links'] ?? defaultCopy['growth-links'];

    return <LaunchPage title={banner.title} subtitle={banner.description}>
        <p className="notice pm-launch-notice">{banner.notice}</p>
        <div className="pm-launch-plans">
            {tiers.map(plan => {
                const current = currentPlanCode === plan.code;
                const free = plan.code === 'free';
                const checkout = (guest ? '/pricing' : '/membership') + '?view=checkout&plan=' + plan.code;
                const planIcon = tierCopy[`${plan.code}Icon` as PlanIconField];
                return <LaunchCard key={plan.code} title={plan.name}>
                    {planIcon && <img src={applicationUrl(planIcon)} alt="" width="24" height="24" style={{objectFit:'contain'}}/>}
                    <span className={free ? 'tag green' : 'tag ink'}>{current ? tierCopy.currentLabel : free ? tierCopy.startLabel : content.comparison.recommended && plan.code === 'plus' ? content.comparison.recommended : tierCopy.paidLabel}</span>
                    <p>{plan.benefits.find(benefit => benefit.trim()) ?? tierCopy.benefitFallback}</p>
                    <div className="pm-launch-actions">
                        {free && available('/learning') && <AppLink variant="btn" href="/learning">{tierCopy.browseLabel}</AppLink>}
                        {!free && !!plan.prices.length && <AppLink variant="btn" href={checkout}>{tierCopy.previewLabel.replace(':plan', plan.name)}</AppLink>}
                        {!guest && !current && <AppLink variant="btn outline" href={plansPath}>{tierCopy.manageLabel}</AppLink>}
                        {guest && free && <AppLink variant="btn outline" href="/register">{tierCopy.joinLabel}</AppLink>}
                    </div>
                </LaunchCard>;
            })}
            {!tiers.length && <p>{tierCopy.emptyText}</p>}
        </div>
        {!!tiers.length && <LaunchCard title={comparison.title}>
            <p>{comparison.description}</p>
            <div className="pm-launch-table-scroll" role="region" aria-label={comparison.regionLabel} tabIndex={0}>
                <table className="pm-launch-table">
                    <caption>{comparison.caption}</caption>
                    <thead><tr><th scope="col">{comparison.featureLabel}</th>{tiers.map(plan => <th scope="col" key={plan.code}>{plan.name}</th>)}</tr></thead>
                    {groups.map(key => content[key]).filter(group => group.enabled && group.rows.length > 0).map((group, index) => <tbody key={index}>
                        <tr><th scope="rowgroup" colSpan={tiers.length + 1}>{group.title}</th></tr>
                        {group.rows.map((row, i) => <tr key={i}><th scope="row">{row.label}</th>
                            {tiers.map(plan => <td key={plan.code}>{row[plan.code]}</td>)}</tr>)}
                    </tbody>)}
                    <tfoot><tr><th scope="row">{comparison.catalogPriceLabel}</th>{tiers.map(plan => <td key={plan.code}>
                        {plan.code === 'free' ? 'Free' : plan.prices.length ? plan.prices.map(price => <span className="pm-launch-price" key={price.months}>{catalogMoney(price.amount_minor, price.currency)} / {price.months} {price.months === 1 ? 'month' : 'months'}</span>) : comparison.unavailableLabel}
                    </td>)}</tr></tfoot>
                </table>
            </div>
        </LaunchCard>}
        <nav className="pm-launch-links" aria-label={links.label}>
            {guest ? <AppLink href="/login">{links.loginLabel}</AppLink> : <>
                <AppLink href={billingPath}>{links.billingLabel}</AppLink>
                <AppLink href="/membership?view=usage">{links.usageLabel}</AppLink>
                <AppLink href={plansPath}>{links.manageAccessLabel}</AppLink>
                <AppLink href="/dashboard?growth=overview">{links.growthLabel}</AppLink>
            </>}
            {available('/how-to-purchase') && <AppLink href="/how-to-purchase">{links.paymentLabel}</AppLink>}
            {available('/refund-policy') && <AppLink href="/refund-policy">{links.refundLabel}</AppLink>}
            {available('/help-center') && <AppLink href={guest ? '/contact?view=support' : '/help-center/contact'}>{links.helpLabel}</AppLink>}
        </nav>
    </LaunchPage>;
}
