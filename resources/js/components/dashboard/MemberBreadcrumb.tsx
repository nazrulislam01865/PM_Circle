import { MemberAccessLink } from './MemberAccessLink';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import type { MemberCrumb } from './memberBreadcrumbs';

export function MemberBreadcrumb({ items }: { items: readonly MemberCrumb[] }) {
    const { available } = usePageVisibility();
    if (!items.length) return null;
    return <nav className="pm-member-breadcrumb" aria-label="Breadcrumb">
        <ol>{items.map((item, index) => {
            const last = index === items.length - 1;
            return <li key={`${index}-${item.label}`}>
                {index > 0 && <span className="pm-member-breadcrumb-separator" aria-hidden="true">/</span>}
                {!last && item.href && available(item.href) ? <MemberAccessLink href={item.href} label={item.label}>{item.label}</MemberAccessLink> : <span aria-current={last ? 'page' : undefined}>{item.label}</span>}
            </li>;
        })}</ol>
    </nav>;
}
