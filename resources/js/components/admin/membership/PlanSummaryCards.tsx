import { formatAmount } from '@/components/onboarding/SignupPlanCard';
import { availableDurations, durationLabel, planCodes, planName, type Duration, type SignupPlan } from './catalog';
import type { Matrix } from '@/components/admin/module-access/AccessMatrix';

export function PlanSummaryCards({ prices, signupPlans, matrix, codes = [...planCodes] }: { codes?: string[]; prices: Duration[]; signupPlans: SignupPlan[]; matrix: Matrix }) {
    return <div className="pm-module-plans">
        {codes.map((code, index) => {
            const plan = signupPlans.find(item => item.code === code);
            const terms = availableDurations(code, prices);
            const price = terms[0];
            const availability = !plan ? 'Not configured' : !plan.active ? 'Inactive plan' : !plan.signup_visible ? 'Hidden at signup' : !price ? 'No available duration' : code === 'free' ? 'Free membership' : terms.map(term => durationLabel(term.months)).join(' · ');
            return <article className="pm-admin-panel pm-module-plan" key={code}>
                <div><h2>{planName(code, signupPlans)}</h2><small>{availability}</small></div>
                <div className="pm-module-price">
                    <strong>{price ? `${formatAmount(price.amount_minor, price.currency)}${code === 'free' ? '' : ` / ${durationLabel(price.months)}`}` : 'Not configured'}</strong>
                    <small>{matrix.tokens[index] === '' ? '—' : Number(matrix.tokens[index]).toLocaleString('en-US')} {index === 0 ? 'once' : '/ month'}</small>
                </div>
            </article>;
        })}
    </div>;
}
