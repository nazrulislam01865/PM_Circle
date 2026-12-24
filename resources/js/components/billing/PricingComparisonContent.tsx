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
export type PricingPlanCode = 'free' | 'plus' | 'pro';

function money(minor: number): string {
    return `BDT ${(minor / 100).toLocaleString('en-BD', { maximumFractionDigits: 0 })}`;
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
    const [duration, setDuration] = useState(1);
    const [proDuration, setProDuration] = useState(1);
    const planByCode = (code: PricingPlanCode) => plans.find(plan => plan.code === code);
    const planPrice = (code: PricingPlanCode, months = 1) =>
        planByCode(code)?.prices.find(price => price.months === months)?.amount_minor;

    const plusOptions = [...(planByCode('plus')?.prices ?? [])].sort((a, b) => a.months - b.months);
    const selectedPlus = plusOptions.find(option => option.months === duration) ?? plusOptions[0];
    const proOptions = [...(planByCode('pro')?.prices ?? [])].sort((a, b) => a.months - b.months);
    const selectedPro = proOptions.find(option => option.months === proDuration) ?? proOptions[0];
    const plusMonthly = selectedPlus ? money(selectedPlus.amount_minor / selectedPlus.months) : null;

    // Catalog controls columns and actions, not whether feature rows are visible.
    const previewByCode = (code: PricingPlanCode) => !planByCode(code) && code !== 'free' ? previewPlans.find(plan => plan.code === code) : undefined;
    const codes = (['free', 'plus', 'pro'] as const).filter(code => planByCode(code) || previewByCode(code));
    const hasPreview = codes.some(code => previewByCode(code));
    const freeOnly = !planByCode('plus') && !planByCode('pro') && !!planByCode('free');
    if (!codes.length) return <section className="pm-compare-page">{notice}{error && <p role="alert">{error}</p>}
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
            <table className="pm-compare-table" data-plan-count={codes.length}>
                <colgroup><col className="pm-compare-feature-col"/>{codes.map(code => <col key={code}/>)}</colgroup>
                <thead><tr>
                    <th className="pm-compare-header-feature" scope="col"><strong>{comparison.title}</strong><span>{comparison.description}</span></th>
                    {planByCode('free') && <th scope="col"><strong>{planByCode('free')?.name}</strong>{!freeOnly && <b>{money(planPrice('free') ?? 0)}</b>}<span>{comparison.freeNote}</span></th>}
                    {previewByCode('plus') && <th scope="col"><strong>{previewByCode('plus')?.name}</strong><span>Coming soon</span></th>}
                    {planByCode('plus') && <th scope="col" className="pm-compare-plus">
                        <span className="pm-compare-recommended">{comparison.recommended}</span>
                        <strong>{planByCode('plus')?.name}</strong>
                        <b>{plusMonthly ? <>{plusMonthly} <span className="pm-compare-per-month">{comparison.perMonth}</span></> : comparison.priceUnavailable}</b>
                        <div className="pm-compare-duration">
                            <PMDropdown id="pm-compare-duration" aria-label={comparison.durationLabel} required value={String(selectedPlus?.months ?? '')} onValueChange={value => setDuration(Number(value))} options={plusOptions.map(option => ({value: String(option.months), label: durationLabel(option.months)}))} placeholder={comparison.priceUnavailable} disabled={!plusOptions.length}/>
                        </div>
                        <small>{plusOptions.filter(option => option.months !== 1).map(option => `${durationLabel(option.months)}: ${money(option.amount_minor)}`).join(' · ')}</small>
                    </th>}
                    {previewByCode('pro') && <th scope="col"><strong>{previewByCode('pro')?.name}</strong><span>Coming soon</span></th>}
                    {planByCode('pro') && <th scope="col"><strong>{planByCode('pro')?.name}</strong><b>{selectedPro ? <>{money(selectedPro.amount_minor / selectedPro.months)} <span className="pm-compare-per-month">{comparison.perMonth}</span></> : comparison.priceUnavailable}</b><span>{comparison.proNote}</span>
                        {(proOptions.length > 1 || (selectedPro && selectedPro.months !== 1)) && <div className="pm-compare-duration"><PMDropdown id="pm-compare-pro-duration" aria-label="Pro duration" required value={String(selectedPro?.months ?? '')} onValueChange={value => setProDuration(Number(value))} options={proOptions.map(option => ({value: String(option.months), label: durationLabel(option.months)}))} placeholder={comparison.priceUnavailable}/></div>}
                    </th>}
                </tr></thead>
                <PlanComparisonRows codes={codes} sections={[settings.community, settings.learning, settings.exams, settings.career, settings['ai-support']]}/>
                <tfoot><tr>
                    <th scope="row">{actions.title}</th>
                    {codes.map(code => <td key={code} className={code === 'plus' ? 'pm-compare-plus' : undefined}>
                        {previewByCode(code) ? <span>Not available yet</span> : renderAction(code, code === 'plus' ? selectedPlus?.months : code === 'pro' ? selectedPro?.months : undefined)}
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
