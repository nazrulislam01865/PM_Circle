import { Crown, Sparkle } from 'lucide-react';
import '@/../css/pm-plan-badge.css';

/** The stored plan "premium" is sold as Plus. */
export const planTier = (plan: string): 'free' | 'plus' | 'pro' => plan === 'pro' ? 'pro' : plan === 'free' ? 'free' : 'plus';

/** One look per plan, shared by the header, the account menu and the profile. */
export function PlanBadge({ plan, member = false, small = false }: { plan: string; member?: boolean; small?: boolean }) {
    const tier = planTier(plan);
    return <span className={`pm-plan-badge is-${tier}${small ? ' is-small' : ''}`}>
        {!small && tier === 'pro' && <Crown size={13} fill="currentColor" aria-hidden="true"/>}
        {!small && tier === 'plus' && <Sparkle size={12} fill="currentColor" aria-hidden="true"/>}
        {tier === 'free' ? (member ? 'Free member' : 'Free') : tier === 'pro' ? 'pro' : 'plus'}
    </span>;
}
