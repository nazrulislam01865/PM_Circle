import { GrowthMobileIcon } from '@/components/pm/GrowthMobileIcon';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { applicationUrl } from '@/lib/application-url';
import type { ReactNode } from 'react';
import '@/../css/pm-prototype-guest-menu.css';

type Glyph = Parameters<typeof GrowthMobileIcon>[0]['name'];
export type MobileNavigationRailItem = { href: string; label: string; short?: string; glyph: Glyph; current?: 'page' | 'location' };

/** The prototype's phone bottom bar (shown at 800px and below), shared by the public and member headers.
 *  Callers filter items for page visibility; `renderLink` lets the member header show plan-locked items. */
export function MobileNavigationRail({ items, moreLabel, moreId, moreOpen, onMore, onNavigate, renderLink, className }: {
    items: MobileNavigationRailItem[];
    moreLabel: string;
    moreId: string;
    moreOpen: boolean;
    onMore: (trigger: HTMLButtonElement) => void;
    onNavigate?: () => void;
    renderLink?: (item: MobileNavigationRailItem, content: ReactNode) => ReactNode | undefined;
    className?: string;
}) {
    const Link = usePrimaryNavigationLink();
    return <nav className={`pmw-bottom pm-prototype-guest-rail${className ? ` ${className}` : ''}`} aria-label="Mobile navigation">
        {items.map(item => {
            const content = <><GrowthMobileIcon name={item.glyph}/>{item.short ?? item.label}</>;
            return renderLink?.(item, content) ?? <Link key={item.href} href={applicationUrl(item.href)} aria-current={item.current} onClick={onNavigate}>{content}</Link>;
        })}
        <button type="button" aria-haspopup="dialog" aria-controls={moreId} aria-expanded={moreOpen} onClick={event => onMore(event.currentTarget)}><GrowthMobileIcon name="more"/>{moreLabel}</button>
    </nav>;
}
