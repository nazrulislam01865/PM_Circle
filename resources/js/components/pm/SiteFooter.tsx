import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { MemberFooter } from '@/components/pm/MemberFooter';
import { HomeFooter } from '@/components/home/v2/HomeFooter';

import type { PmpPublicContent } from '@/types/pmp-public';
import { shouldShowMemberFooter, shouldShowSiteFooter } from '@/components/pm/siteFooterVisibility';

/** One approved footer presentation for public, member and auth pages. */
export function SiteFooter({ member = false, pmpFooterContent, variant, homeEventsVisible = true, homeAiVisible = true }: { member?: boolean; pricingPrototype?: boolean; variant?: 'pmp' | 'contact' | 'home'; homeEventsVisible?: boolean; homeAiVisible?: boolean; pmpFooterContent?: PmpPublicContent['footer'] }) {
    const page = usePage<{ siteFooter?: PmpPublicContent['footer'] }>();
    const { available } = usePageVisibility();
    const source = page.props.siteFooter ?? pmpFooterContent;
    const content = source ? { ...source,
        columns: source.columns.map(column => ({ ...column, links: column.links.filter(link => available(link.href)) })),
        bottom_links: source.bottom_links.filter(link => available(link.href)),
        member_links: source.member_links.filter(link => available(link.href)),
        socials: source.socials.filter(link => !link.href || available(link.href)),
    } : undefined;

    if (member) return shouldShowMemberFooter(page.url) && content ? <MemberFooter content={content}/> : null;

    // Existing Laravel shared props provide the cached footer. Avoid additional frontend requests.
    if (!shouldShowSiteFooter(page.url) || !content) return null;

    return <HomeFooter content={content} eventsVisible={homeEventsVisible} aiVisible={homeAiVisible}/>;
}
