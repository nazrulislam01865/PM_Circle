import type { ProfileRewardData } from '../../types/reward';

// Refresh hint only: never store a coupon or use browser data to grant eligibility.
// Inertia history can restore an older Home payload after editing the profile,
// including a previous 100% score with a now-invalid reward.
let latest: { memberId: number; completion: number; rewardStatus?: ProfileRewardData['status'] | null } | undefined;

export function rememberProfileCompletion(memberId: number, completion: number, rewardStatus?: ProfileRewardData['status'] | null): void {
    latest = { memberId, completion, rewardStatus };
}

export function needsProfileCompletionRefresh(memberId: number, completion: number, rewardStatus?: ProfileRewardData['status'] | null): boolean {
    return latest?.memberId === memberId && (latest.completion !== completion
        || (latest.rewardStatus !== undefined && rewardStatus !== undefined && latest.rewardStatus !== rewardStatus));
}

/** A finalized reward is immutable; an older history entry must not show it as available. */
export function hasFinalizedProfileReward(memberId: number, rewardStatus: ProfileRewardData['status'] | null): boolean {
    return latest?.memberId === memberId
        && (latest.rewardStatus === 'issued_once' || latest.rewardStatus === 'redeemed' || latest.rewardStatus === 'expired')
        && (rewardStatus === 'ready' || rewardStatus === 'pending');
}
