import { Crown, Sparkles } from 'lucide-react';
import '@/../css/pm-plan-badge.css';

/** The stored plan "premium" is sold as Plus. */
export const planTier = (plan: string): 'free' | 'plus' | 'pro' => plan === 'pro' ? 'pro' : plan === 'free' ? 'free' : 'plus';

/** One look per plan everywhere: green for Free, violet with a sparkle for Plus, gold with a crown for Pro. */
export function PlanBadge({ plan, small = false }: { plan: string; member?: boolean; small?: boolean }) {
    const tier = planTier(plan);
    const Icon = tier === 'pro' ? Crown : tier === 'plus' ? Sparkles : null;
    return <span className={`pm-plan-badge is-${tier}${small ? ' is-small' : ''}`}>
        {Icon && <Icon size={small ? 9 : 13} aria-hidden="true"/>}
        {tier === 'free' ? 'Free' : tier === 'pro' ? 'Pro' : 'Plus'}
    </span>;
}

/** Which plans open a course or simulator. "paid" means both Plus and Pro. */
export function CourseTierBadge({ tier }: { tier: string }) {
    const paid = tier.toLowerCase() === 'paid';
    return <span className="pm-plan-badges">
        {paid ? <><PlanBadge plan="plus"/><PlanBadge plan="pro"/></> : <PlanBadge plan={tier.toLowerCase()}/>}
    </span>;
}
