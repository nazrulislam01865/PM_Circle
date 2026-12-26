import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { MemberFooter } from '@/components/pm/MemberFooter';
import { HomeFooter } from '@/components/home/v2/HomeFooter';

import type { PmpPublicContent } from '@/types/pmp-public';
import type { ReactNode } from 'react';
import { shouldShowMemberFooter, shouldShowSiteFooter } from '@/components/pm/siteFooterVisibility';

/** One approved footer presentation for public, member and auth pages. */
/** `memberLead` (member footer only) is supplied by the member layout so guest pages never load member code. */
export function SiteFooter({ member = false, memberLead, pmpFooterContent, variant: _variant, homepageChrome = false, homeEventsVisible = true, homeAiVisible = true }: { member?: boolean; memberLead?: ReactNode; pricingPrototype?: boolean; homepageChrome?: boolean; variant?: 'pmp' | 'contact' | 'home'; homeEventsVisible?: boolean; homeAiVisible?: boolean; pmpFooterContent?: PmpPublicContent['footer'] }) {
    const page = usePage<{ siteFooter?: PmpPublicContent['footer']; growthNewsroomEnabled?: boolean }>();
    const visibility = usePageVisibility();
    // Growth pages previously withheld Newsroom links when its feature was off.
    const available = (href: string) => visibility.available(href) && (!homepageChrome || page.props.growthNewsroomEnabled !== false || !/^\/(?:home\/)?(?:newsletter|newsroom)(?:[/?#]|$)/.test(href));
    const source = page.props.siteFooter ?? pmpFooterContent;
    const content = source ? { ...source,
        columns: source.columns.map(column => ({ ...column, links: column.links.filter(link => available(link.href)) })),
        bottom_links: source.bottom_links.filter(link => available(link.href)),
        member_links: source.member_links.filter(link => available(link.href)),
        socials: source.socials.filter(link => !link.href || available(link.href)),
    } : undefined;

    if (member) return shouldShowMemberFooter(page.url) && content ? <MemberFooter content={content} lead={memberLead}/> : null;

    // Existing Laravel shared props provide the cached footer. Avoid additional frontend requests.
    if (!shouldShowSiteFooter(page.url) || !content) return null;

    return <HomeFooter content={content} homepageChrome={homepageChrome} eventsVisible={homeEventsVisible} aiVisible={homeAiVisible}/>;
}
