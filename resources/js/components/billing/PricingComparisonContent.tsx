import { PlanBadge } from '@/components/pm/PlanBadge';
import { LegacyPageHeading } from '@/components/pm/PublicPageBanner';
import { useState, type ReactNode } from 'react';
import { PlanComparisonRows } from '@/components/billing/PlanComparison';
import defaults from '@/data/compare-plans.json';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { ProfileImportIllustration } from '@/components/billing/ProfileImportIllustration';
import type { PlanPreview } from '@/components/onboarding/SignupPlanCard';
import type { Plan } from '@/components/billing/PlanCard';
import {
    Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';

export type PricingContent = typeof defaults;
export type PricingPlanCode = string;

function money(minor: number, currency: string): string {
    return `${currency} ${(minor / 100).toLocaleString('en-BD', { maximumFractionDigits: 2 })}`;
}

/** The single comparison experience for public pricing and authenticated membership management. */
export function PricingComparisonContent({ plans, previewPlans = [], renderAction, notice, error, billingFineprint, content, memberView = false }: {
    plans: Plan[];
    previewPlans?: PlanPreview[];
    renderAction: (plan: PricingPlanCode, months?: number) => ReactNode;
    notice?: ReactNode;
    error?: string | null;
    billingFineprint?: string;
    content?: PricingContent;
    memberView?: boolean;
}) {
    const settings = content ?? defaults;
    const { banner, comparison, actions, notes } = settings;
    const profileImport = settings['profile-import'];
    const durationLabel = (months: number) => months === 1 ? comparison.monthlyLabel : months === 12 ? comparison.yearlyLabel : `${months} ${comparison.monthsLabel}`;
    const [duration, setDuration] = useState<Record<string, number>>({});
    const planByCode = (code: string) => plans.find(plan => plan.code === code);
    const previewByCode = (code: string) => planByCode(code) ? undefined : previewPlans.find(plan => plan.code === code);
    const codes = [...new Set([...plans, ...previewPlans].map(plan => plan.code))];
    const hasPreview = previewPlans.length > 0;
    const freeOnly = !!planByCode('free') && !plans.some(plan => plan.code !== 'free');
    const selected = (plan?: Plan) => plan?.prices.find(price => price.months === duration[plan.code]) ?? plan?.prices[0];
    if (!codes.length) return <section className={content ? 'pm-compare-page pm-public-compare' : 'pm-compare-page'}>{notice}{error && <p role="alert">{error}</p>}
        <p>Membership plans are not currently available.</p></section>;

    return <div className={`pm-compare-page${content ? ' pm-public-compare' : ''}`}>
        <LegacyPageHeading><div className="pm-compare-intro">
            <h1>{banner.title}</h1>
            <p>{banner.description}</p>
        </div></LegacyPageHeading>

        {notice}
        {error && <p role="alert" className="pm-compare-error">{error}</p>}

        {freeOnly && <p className="pm-compare-availability">Only the {planByCode('free')?.name} plan is currently available. {hasPreview ? 'Other listed plans are coming soon. Their planned features are provided for comparison only; prices and activation are not available.' : 'Its features are shown below.'}</p>}
        <div className="pm-compare-scroll" tabIndex={0} role="region" aria-label={comparison.regionLabel}>
            <table className="pm-compare-table" data-plan-count={codes.length} style={codes.length>3 ? {minWidth:`${16+codes.length*10}rem`} : undefined}>
                <colgroup><col className="pm-compare-feature-col" style={codes.length>3?{width:'16rem'}:undefined}/>{codes.map(code => <col key={code} style={codes.length>3?{width:'auto'}:undefined}/>)}</colgroup>
                <thead><tr>
                    <th className="pm-compare-header-feature" scope="col"><strong>{comparison.title}</strong><span>{comparison.description}</span></th>
                    {codes.map(code => {
                        const plan = planByCode(code);
                        if (!plan) return <th key={code} scope="col"><strong>{previewByCode(code)?.name}</strong><span>Coming soon</span></th>;
                        const price = selected(plan);
                        return <th key={code} scope="col" className={code === 'plus' ? 'pm-compare-plus' : undefined}>
                            {code === 'plus' && <span className="pm-compare-recommended">{comparison.recommended}</span>}
                            <strong><PlanBadge plan={plan.code}/></strong>
                            {code === 'free' ? <span>{comparison.freeNote}</span> : <>
                                <b>{price ? <>{money(price.amount_minor/price.months, price.currency)} <span className="pm-compare-per-month">{comparison.perMonth}</span></> : comparison.priceUnavailable}</b>
                                {!!plan.prices.length && <div className="pm-compare-duration"><PMDropdown id={'pm-compare-duration-'+code} placeholder={comparison.priceUnavailable} aria-label={plan.name+' duration'} required value={String(price?.months ?? '')} onValueChange={value => setDuration(prev => ({...prev,[code]:Number(value)}))} options={plan.prices.map(option => ({value:String(option.months),label:durationLabel(option.months)}))}/></div>}
                                {price && <small>{money(price.amount_minor,price.currency)} for {durationLabel(price.months)}</small>}
                            </>}
                            {plan.benefits?.length > 0 && <small>{plan.benefits.join(' · ')}</small>}
                        </th>;
                    })}
                </tr></thead>
                <PlanComparisonRows codes={codes} sections={[settings.community, settings.learning, settings.exams, settings.career, settings['ai-support']]}/>
                <tfoot><tr>
                    <th scope="row">{actions.title}</th>
                    {codes.map(code => <td key={code} className={code === 'plus' ? 'pm-compare-plus' : undefined}>
                        {previewByCode(code) ? <span>Not available yet</span> : code !== 'free' && !selected(planByCode(code)) ? <span>Not available for checkout</span> : renderAction(code, selected(planByCode(code))?.months)}
                    </td>)}
                </tr></tfoot>
            </table>
        </div>

        {!freeOnly && notes.enabled && <p className="pm-compare-fineprint">{notes.privacyNote}<br/>{billingFineprint ?? notes.billingNote}</p>}

        {profileImport.enabled && <section className="pm-compare-import pm-panel" aria-labelledby="pm-profile-import-heading">
            <ProfileImportIllustration />
            <div className="pm-compare-import-copy">
                <h2 id="pm-profile-import-heading">{profileImport.title}</h2>
                <p>{content ? profileImport.description : <>Add your LinkedIn link or upload your own LinkedIn PDF / profile export.<br className="pm-compare-import-break"/> Review imported details before saving.</>}</p>
                <small>{profileImport.note}</small>
            </div>
            <Dialog>
                <DialogTrigger asChild><button type="button" className="pm-button pm-button-outline pm-button-sm pm-compare-import-action">{profileImport.linkLabel}</button></DialogTrigger>
                <DialogContent className={content || memberView ? 'pm-public-compare-dialog' : undefined}>
                    <DialogHeader>
                        <DialogTitle>{profileImport.dialogTitle}</DialogTitle>
                        <DialogDescription>{profileImport.dialogDescription}</DialogDescription>
                    </DialogHeader>
                    <p className={content || memberView ? 'pm-compare-dialog-body' : 'text-sm leading-relaxed text-slate-700'}>{profileImport.dialogBody}</p>
                </DialogContent>
            </Dialog>
        </section>}
    </div>;
}
