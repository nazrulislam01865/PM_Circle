import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { usePrimaryNavigationLink } from '@/hooks/use-primary-navigation-link';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import type { HomepagePresentation } from '@/types/homepage-presentation';
import { HomePhoto } from './HomePhoto';
import { HomeAction } from './HomeUi';
import { useRewardOfferDialog } from '@/components/rewards/RewardOfferDialog';

// The bar sits above the header. Remember a dismissal for the browsing session, or it
// returns on the next visit and pushes the header down again. The server snapshot keeps hydration consistent.
const offerDismissedKey = 'pm-offer-bar-dismissed';
const offerListeners = new Set<() => void>();
let offerDismissed: boolean | undefined;
function readOfferDismissed(): boolean {
    if (offerDismissed === undefined) {
        try { offerDismissed = window.sessionStorage.getItem(offerDismissedKey) === '1'; } catch { offerDismissed = false; }
    }
    return offerDismissed;
}
function subscribeOfferDismissed(listener: () => void) {
    offerListeners.add(listener);
    return () => { offerListeners.delete(listener); };
}
function dismissOffer() {
    offerDismissed = true;
    try { window.sessionStorage.setItem(offerDismissedKey, '1'); } catch { /* storage unavailable */ }
    offerListeners.forEach(listener => listener());
}

export function HomeOfferBar({ discountLabel }: { discountLabel?: string }) {
    const visible = !useSyncExternalStore(subscribeOfferDismissed, readOfferDismissed, () => false);
    const openOffer = useRewardOfferDialog();
    const { available } = usePageVisibility();
    if (!visible || !discountLabel || !available('/simulators')) return null;
    return <div className="pm-v2-offer-bar"><span className="pm-v2-offer-copy"><strong>Exam Simulator offer</strong> · Complete your profile to get {discountLabel.replace(/\s+off$/i, '')} off</span>
        <span><button type="button" className="pm-v2-offer-link" onClick={() => openOffer?.()}>View offer</button></span>
        <button type="button" aria-label="Dismiss promotional offer" onClick={dismissOffer}><X aria-hidden="true"/></button></div>;
}

export function HomeHero({ hero }: { hero: HomepagePresentation['hero'] }) {
    const [index, setIndex] = useState(0);
    const { available } = usePageVisibility();
    const slides = hero.slides.filter(slide => available(slide.primary_url));
    const activeIndex = Math.min(index, slides.length - 1);
    const slide = slides[activeIndex];
    const move = (step: number) => setIndex((activeIndex + step + slides.length) % slides.length);
    if (!slide) return null;
    return <>
        <section className="pm-v2-hero" data-home-slide={slide.photo === 'scrum' ? 'learning' : slide.photo === 'hero-community' ? 'community' : slide.photo} aria-label="Welcome to PMwaypoint">
            <HomePhoto key={slide.photo} photo={slide.photo} source={slide.image} alt="" className="pm-v2-hero-image" eager/>
            <div className="pm-v2-hero-overlay"/>
            <div className="pm-v2-container pm-v2-hero-inner"><div className="pm-v2-hero-copy">
                <p className="pm-v2-kicker">{slide.eyebrow}</p><h1>{slide.title}</h1><p>{slide.description}</p>
                <div className="pm-v2-hero-actions"><HomeAction primary href={slide.primary_url}>{slide.primary}</HomeAction>
                    <HomeAction href={slide.secondary_url}>{slide.secondary}</HomeAction></div>
            </div></div>
        </section>
        {slides.length > 1 && <div className="pm-v2-hero-tabs"><div role="group" aria-label="Choose homepage slide" className={`pm-v2-hero-tabs-inner${slides.length !== 3 ? ' pm-v2-hero-tabs-variable' : ''}`}>
            <button type="button" aria-label="Previous homepage slide" onClick={() => move(-1)}><ChevronLeft aria-hidden="true"/></button>
            {slides.map((item, i) => <button type="button" key={i} className={`pm-v2-hero-tab${activeIndex === i ? ' is-active' : ''}`} aria-current={activeIndex === i ? 'true' : undefined} onClick={() => setIndex(i)}>{item.tab}</button>)}
            <button type="button" aria-label="Next homepage slide" onClick={() => move(1)}><ChevronRight aria-hidden="true"/></button>
        </div></div>}
    </>;
}

export function HomeQuickLinks({ content }: { content: HomepagePresentation['quick_links'] }) {
    const Link = usePrimaryNavigationLink();
    const { available } = usePageVisibility();
    const items = content.items.filter(item => available(item.href));
    if (!items.length) return null;
    return <nav className={`pm-v2-quick-links${items.length !== 4 ? ' pm-v2-quick-links-variable' : ''}`} aria-label="Homepage quick links"><div className="pm-v2-container">
        {items.map((item,i)=><Link key={i} href={applicationUrl(item.href)}>{item.label}</Link>)}
    </div></nav>;
}
