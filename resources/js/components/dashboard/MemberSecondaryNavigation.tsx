import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { MemberAccessLink } from './MemberAccessLink';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { memberNavigationForUrl } from '@/components/dashboard/memberNavigation';

/** The second, text-only navigation row below the authenticated primary header.
 * In-page tabs (post scopes, scenario filters and PMP views) remain the third layer. */
export function MemberSecondaryNavigation() {
    const { url } = usePage();
    const { available } = usePageVisibility();
    const { section, active, secondary } = memberNavigationForUrl(url);

    return <nav className="pm-member-secondary" aria-label={`${section} navigation`}>
        <div className="pm-member-secondary-inner">
            {secondary.filter(item => available(item.href || '/simulators/business-analysis')).map(item => item.disabled
                ? <span key={item.id} className="pm-member-secondary-item is-disabled" aria-disabled="true" title="Coming soon">{item.label}</span>
                : <MemberAccessLink key={item.id} href={item.href} label={item.label} sample={item.id === 'pmp'} results={item.id === 'interview'} className={`pm-member-secondary-item${active === item.id ? ' is-active' : ''}`}>{item.label}</MemberAccessLink>)}
        </div>
    </nav>;
}
