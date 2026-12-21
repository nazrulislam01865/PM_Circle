import type { AuthLayoutProps } from '@/types';
import { AuthPageFrame } from '@/layouts/pm/AuthPageFrame';
export default function AuthSimpleLayout({children,title,description}: AuthLayoutProps) {
    return <AuthPageFrame headerLinkHref="/login" headerLinkLabel="Sign in" headerPrompt="Already a member?" showRewardOffer={false}>
        <section><h2>{title}</h2>{description&&<p style={{margin:'8px 0 20px'}}>{description}</p>}{children}</section>
    </AuthPageFrame>;
}
