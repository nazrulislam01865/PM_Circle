import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ReactNode, RefObject } from 'react';

export function HomeSectionTitle({ id, title, description, action, href, actions }: {
    id: string; title: string; description?: string; action?: string; href?: string; actions?: ReactNode;
}) {
    const Link = usePrimaryNavigationLink();
    const { available } = usePageVisibility();
    return <div className="pm-v2-section-heading"><div><h2 id={id}>{title}</h2>{description && <p>{description}</p>}</div>
        {actions ?? (action && href && available(href) && <Link href={applicationUrl(href)} className="pm-v2-text-link">{action}</Link>)}</div>;
}

export function HomeAction({ children, href, primary = false, className = '' }: {
    children: ReactNode; href: string; primary?: boolean; className?: string;
}) {
    const Link = usePrimaryNavigationLink();
    const { available } = usePageVisibility();
    if (!available(href)) return null;
    return <Link href={applicationUrl(href)} className={`pm-v2-button ${primary ? 'pm-v2-button-primary' : ''} ${className}`.trim()}>{children}</Link>;
}

export function HomeCarouselControls({ label, previous, next, previousDisabled = false, nextDisabled = false }: {
    label: string; previous: () => void; next: () => void; previousDisabled?: boolean; nextDisabled?: boolean;
}) {
    return <div className="pm-v2-arrows"><button type="button" onClick={previous} disabled={previousDisabled} aria-label={`Previous ${label}`}><ChevronLeft aria-hidden="true"/></button>
        <button type="button" onClick={next} disabled={nextDisabled} aria-label={`Next ${label}`}><ChevronRight aria-hidden="true"/></button></div>;
}

export function moveCard(scroller: RefObject<HTMLDivElement | null>, direction: number, wrap = true): void {
    const node = scroller.current;
    if (!node) return;
    const card = node.firstElementChild;
    if (!card) return;
    const gap = Number.parseFloat(getComputedStyle(node).columnGap) || 0;
    const step = card.getBoundingClientRect().width + gap;
    const max = node.scrollWidth - node.clientWidth;
    const target = wrap && direction > 0 && node.scrollLeft >= max - 4 ? 0 :
        wrap && direction < 0 && node.scrollLeft <= 4 ? max : Math.max(0, Math.min(max, node.scrollLeft + direction * step));
    node.scrollTo({ left: target, behavior: 'smooth' });
}
