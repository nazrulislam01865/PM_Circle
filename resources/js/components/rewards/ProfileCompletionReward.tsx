import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { ArrowRight, Check, Clock3, Copy, Gift } from 'lucide-react';
import { useState } from 'react';
import type { ProfileRewardData, RewardPromotionData } from '@/types/reward';

/** One member reward card, shared without page-specific presentation. */
export function ProfileCompletionReward({ reward }: { reward: ProfileRewardData | null }) {
    const [copiedCode, setCopiedCode] = useState<string | null>(null);
    const [copyError, setCopyError] = useState('');
    if (!reward) return null;

    const ready = reward.status === 'ready' && Boolean(reward.code);
    const copied = ready && copiedCode === reward.code;
    const title = ready ? 'Your profile reward is ready'
        : reward.status === 'expired' ? 'Your profile reward has expired'
        : reward.status === 'redeemed' ? 'Your profile reward was used'
        : reward.status === 'issued_once' ? 'Profile reward already issued' : 'Profile reward';

    async function copyCode() {
        if (!ready || !reward?.code) return;
        try {
            await navigator.clipboard.writeText(reward.code);
            setCopiedCode(reward.code);
            setCopyError('');
        } catch {
            setCopiedCode(null);
            setCopyError('Unable to copy automatically. Select and copy your code.');
        }
    }

    return <section className="pm-profile-reward-card" aria-label="Profile completion reward">
        <div className="pm-profile-reward-heading">
            <span className="pm-profile-reward-icon" aria-hidden="true"><Gift size={20} strokeWidth={1.7} /></span>
            <h2>{title}</h2>
            {reward.status === 'pending' && <span className="pm-profile-reward-locked">Locked</span>}
        </div>
        <div className="pm-profile-reward-main">
            <p className={ready || reward.status === 'pending' ? undefined : 'pm-profile-reward-note'}>{ready ? `Use your code for ${reward.discountLabel} an eligible Exam Simulator.`
                : reward.status === 'pending' ? `Complete your profile to earn ${reward.discountLabel} an eligible Exam Simulator.`
                : reward.status === 'redeemed' ? 'Your reward has already been redeemed. Profile rewards are generated only once.'
                : reward.status === 'expired' ? 'Your reward has expired. Profile rewards are generated only once.'
                : 'Profile rewards are generated only once. Completing your profile again will not generate or restore a coupon code.'}</p>
            {reward.status === 'pending' && <Link className="pm-profile-reward-complete" href={applicationUrl("/settings/profile?tab=edit")}>Complete profile <ArrowRight size={16} aria-hidden="true" /></Link>}
            {ready && <>
                <div className="pm-profile-reward-code-row"><span className="pm-profile-reward-code" aria-label="Coupon code">{reward.code}</span><button type="button" className="pm-profile-reward-copy" onClick={copyCode} aria-label={copied ? 'Coupon code copied' : 'Copy coupon code'}>{copied ? <Check size={16} aria-hidden="true"/> : <Copy size={16} aria-hidden="true"/>}{copied ? 'Copied' : 'Copy code'}</button></div>
                {copyError && <p className="pm-profile-reward-error" role="alert">{copyError}</p>}
                {reward.expiresAt && <p className="pm-profile-reward-expiry"><Clock3 size={16} aria-hidden="true"/>Expires {new Date(reward.expiresAt).toLocaleDateString()}</p>}
                <p className="pm-profile-reward-note">Generated only once. Your profile must remain complete.</p>
            </>}
        </div>
    </section>;
}

/** Promotional strip in the homepage's existing exam carousel; no fabricated checkout. */
export function ProfileRewardPromotion({ promotion, isMember }: { promotion: RewardPromotionData | null; isMember: boolean }) {
    if (!promotion) return null;
    return <div className="pm-profile-reward-promotion">
        <Gift size={20} strokeWidth={1.8} aria-hidden="true" />
        <span>{isMember ? 'Complete the required profile fields' : 'Sign up and complete the required profile fields'} to get a code for {promotion.discountLabel} eligible simulator plans.</span>
        <Link href={applicationUrl(isMember ? '/settings/profile' : '/register')}>{isMember ? 'View profile' : 'Join for free'}<ArrowRight size={17} aria-hidden="true"/></Link>
    </div>;
}
