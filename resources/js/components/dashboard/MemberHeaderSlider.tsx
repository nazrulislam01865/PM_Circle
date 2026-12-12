import { usePageVisibility } from '@/components/availability/pageVisibility';
import { MemberAccessLink } from './MemberAccessLink';
import type { MemberFeatureAccess } from '@/types/dashboard';
import { listenToMediaQuery } from '@/lib/mediaQuery';
import { Pause, Play } from 'lucide-react';
import { useEffect, useId, useState } from 'react';

const ROTATION_MS = 6000;

// Navigation-only reminders. All destinations already exist and enforce their own access rules.
// Do not fetch a course catalog, run AI recommendations or change reward eligibility here.
const shortcuts = [
    { title: 'Course spotlight', message: 'Explore project management courses', action: 'Browse courses', href: '/dashboard/learning' },
    { title: 'Exam Simulator', message: 'Practise at your own pace', action: 'View simulator', href: '/exams/pmp' },
    { title: 'Daily challenge', message: 'Put your knowledge into practice', action: 'View challenge', href: '/dashboard/daily-challenge' },
] as const;

/** Compact member announcements; one local timer, with no additional network requests. */
export function MemberHeaderSlider({ completion, access }: { completion?: number; access?: MemberFeatureAccess }) {
    const { available } = usePageVisibility();
    const slides = [...shortcuts, {
        title: 'Profile reminder',
        message: typeof completion === 'number' && completion >= 100
            ? 'Keep your profile up to date'
            : 'Complete your profile',
        action: 'View profile', href: '/settings/profile',
    }].filter(slide => available(slide.href));
    const [position, setPosition] = useState<{ active: number; previous: number | null; revision: number }>({ active: 0, previous: null, revision: 0 });
    const active = Math.min(position.active, Math.max(0, slides.length - 1));
    const previous = position.previous !== null && position.previous < slides.length ? position.previous : null;
    const { revision } = position;
    const [paused, setPaused] = useState(false);
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const [hidden, setHidden] = useState(false);
    const [reducedMotion, setReducedMotion] = useState(false);
    const contentId = useId();
    const selectSlide = (index: number) => setPosition(current => current.active === index ? current : {
        active: index, previous: reducedMotion ? null : current.active, revision: current.revision + 1,
    });
    const rotating = slides.length > 1 && !paused && !hovered && !focused && !hidden && !reducedMotion;

    useEffect(() => {
        const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
        const syncMotion = () => {
            setReducedMotion(preference.matches);
            if (preference.matches) setPosition(current => current.previous === null ? current : { ...current, previous: null });
        };
        const syncVisibility = () => setHidden(document.hidden);
        syncMotion();
        syncVisibility();
        const unsubscribeMotion = listenToMediaQuery(preference, syncMotion);
        document.addEventListener('visibilitychange', syncVisibility);
        return () => {
            unsubscribeMotion();
            document.removeEventListener('visibilitychange', syncVisibility);
        };
    }, []);

    useEffect(() => {
        if (!rotating) return;
        const timer = window.setTimeout(() => setPosition(current => ({
            active: (current.active + 1) % slides.length, previous: current.active, revision: current.revision + 1,
        })), ROTATION_MS);
        return () => window.clearTimeout(timer);
    }, [active, rotating, slides.length]);

    if (!slides.length) return null;
    return <section className="pm-member-header-slider" aria-label="Member shortcuts" aria-roledescription="carousel"
        onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
        onFocusCapture={() => setFocused(true)}
        onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}>
        <div id={contentId} className="pm-member-header-slider-viewport" aria-live={rotating ? 'off' : 'polite'} aria-atomic="true">
            {previous !== null && !reducedMotion && <div key={`out-${revision}`} className="pm-member-header-slider-copy is-leaving" aria-hidden="true" inert
                onAnimationEnd={() => setPosition(current => current.revision === revision ? { ...current, previous: null } : current)}>
                <strong>{slides[previous].title}</strong>
                <span>{slides[previous].message}</span>
                <span className="pm-member-header-slider-action">{slides[previous].action}</span>
            </div>}
            <div key={`in-${revision}`} className={`pm-member-header-slider-copy${previous !== null && !reducedMotion ? ' is-entering' : ''}`}>
                <strong>{slides[active].title}</strong>
                <span>{slides[active].message}</span>
                <MemberAccessLink className="pm-member-header-slider-action" href={slides[active].href} label={slides[active].title} access={access} sample={slides[active].href === '/exams/pmp'}>{slides[active].action}</MemberAccessLink>
            </div>
        </div>
        <div className="pm-member-header-slider-controls" role="group" aria-label="Choose announcement">
            {slides.map((item, index) => <button key={item.title} type="button"
                aria-label={`Show announcement ${index + 1}: ${item.title}`} aria-controls={contentId}
                aria-current={active === index ? 'true' : undefined}
                onClick={() => selectSlide(index)}><span>{index + 1}</span></button>)}
            <button type="button" aria-label={reducedMotion ? 'Automatic rotation disabled by reduced-motion preference' : paused ? 'Resume announcements' : 'Pause announcements'}
                aria-controls={contentId} disabled={reducedMotion} onClick={() => setPaused(value => !value)}>
                {paused || reducedMotion ? <Play aria-hidden="true"/> : <Pause aria-hidden="true"/>}
            </button>
        </div>
    </section>;
}
