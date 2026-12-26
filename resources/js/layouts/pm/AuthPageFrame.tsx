import { useState, type ReactNode } from 'react';
import { useSiteBranding } from '@/components/pm/Brand';
import { usePage } from '@inertiajs/react';
import { UserRound } from 'lucide-react';
import { HomeOfferBar } from '@/components/home/v2/HomeHero';
import { RewardOfferProvider } from '@/components/rewards/RewardOfferDialog';
import { GrowthLayout } from '@/layouts/pm/GrowthLayout';
import '@/../css/pm-growth-profile.css';

type AuthPageFrameProps = {children: ReactNode; headerPrompt: string; headerLinkHref: string; headerLinkLabel: string; className?: string; showRewardOffer?: boolean; artworkSlot?: 'login' | 'signup'};

/** The presentation is shared; account verification, reset policies, and session handling stay on Laravel. */
export function AuthPageFrame({ children, className = '', showRewardOffer = true, artworkSlot }: AuthPageFrameProps) {
    const { auth, rewardPromotion } = usePage<{ auth?: { user?: unknown | null }; rewardPromotion?: { discountLabel: string } | null }>().props;
    const branding = useSiteBranding();
    const [failedArtwork, setFailedArtwork] = useState<string | null>(null);
    const artwork = artworkSlot ? branding[`${artworkSlot}_artwork_url`] : '';
    const hasArtwork = Boolean(artwork && failedArtwork !== artwork);
    const label = rewardPromotion?.discountLabel;
    const extended = className.includes('signup-step-4') || className.includes('signup-complete');
    const isLogin = className.split(' ').includes('pm-login-v8');
    const card = <div className={'card growth-auth-card '+className}>{children}</div>;
    const frame = <GrowthLayout authFlow mainClassName={extended ? 'reader growth-auth-single' : 'wrap section auth growth-auth'}>
        {!extended && <div className="growth-auth-intro"><h1>Get better.<br/><span className="violet">Every day.</span></h1><p>Your professional growth journey starts with one small step.</p>
            {hasArtwork && artwork ? <div className="art m0 growth-auth-custom-art" aria-hidden="true">
                <img src={artwork} alt="" loading="lazy" decoding="async" onError={() => setFailedArtwork(artwork)}/>
            </div> : <div className="art m0" role="img" aria-label="Professional learning community"><span><UserRound className="ico" aria-hidden="true"/>Professional learning community · image</span></div>}
        </div>}
        {isLogin ? <div className="growth-auth-login-rail">{card}</div> : card}
    </GrowthLayout>;

    const offer = <div className="pm-home-v2-shell">{label && <HomeOfferBar discountLabel={label} />}</div>;
    return label && showRewardOffer ? <RewardOfferProvider discountLabel={label} isMember={Boolean(auth?.user)}>
        {offer}{frame}
    </RewardOfferProvider> : frame;
}
