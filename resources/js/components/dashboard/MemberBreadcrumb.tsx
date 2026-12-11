import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import type { MemberCrumb } from './memberBreadcrumbs';

export function MemberBreadcrumb({ items }: { items: readonly MemberCrumb[] }) {
    const Link = usePrimaryNavigationLink();
    const { available } = usePageVisibility();
    if (!items.length) return null;
    return <nav className="pm-member-breadcrumb" aria-label="Breadcrumb">
        <ol>{items.map((item, index) => {
            const last = index === items.length - 1;
            return <li key={`${index}-${item.label}`}>
                {index > 0 && <span className="pm-member-breadcrumb-separator" aria-hidden="true">/</span>}
                {!last && item.href && available(item.href) ? <Link href={applicationUrl(item.href)}>{item.label}</Link> : <span aria-current={last ? 'page' : undefined}>{item.label}</span>}
            </li>;
        })}</ol>
    </nav>;
}
