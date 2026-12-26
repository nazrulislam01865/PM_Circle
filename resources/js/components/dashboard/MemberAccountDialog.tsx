import { Link as InertiaLink, router } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { MemberModal } from '@/components/dashboard/MemberModal';
import { PlanBadge } from '@/components/pm/PlanBadge';
import { memberAccountLinks } from '@/components/pm/memberAccountLinks';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { applicationUrl } from '@/lib/application-url';

/** The prototype's "Your account" dialog, opened from the header avatar. */
export function MemberAccountDialog({ name, role, avatar, visible, plan, onClose }: { name: string; role: string | null; avatar: ReactNode; visible: (href: string) => boolean; plan?: string; onClose: () => void }) {
    const Link = usePrimaryNavigationLink();
    return <MemberModal title="Your account" className="pm-member-account-dialog" onClose={onClose}>
        <div className="pm-member-account-who">{avatar}<div><strong>{name}</strong>{role && <span>{role}</span>}</div></div>
        {plan && <div className="pm-member-account-plan"><PlanBadge plan={plan} member/>{visible('/membership') && <Link href={applicationUrl('/membership')} onClick={onClose}>{plan === 'pro' ? 'View plan' : 'Upgrade'}</Link>}</div>}
        <nav className="pm-member-account-links" aria-label="Your account">
            {memberAccountLinks.filter(item => visible(item.href)).map(({ href, label }) => <Link key={href} href={applicationUrl(href)} onClick={onClose}>{label}</Link>)}
        </nav>
        <InertiaLink href={applicationUrl('/logout')} method="post" as="button" className="pm-member-account-signout" onClick={() => { router.flushAll(); onClose(); }}>Sign out</InertiaLink>
    </MemberModal>;
}
