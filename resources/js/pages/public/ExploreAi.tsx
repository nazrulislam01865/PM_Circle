import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { Head, usePage } from '@inertiajs/react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { LegacyPageHeading, PublicPageBanner } from '@/components/pm/PublicPageBanner';
import { exploreIcons, type ExploreContent } from '@/data/explore-ai';
import { ExploreAction, ExploreAiFeature, ExplorePhoto, ExploreSource } from '@/components/explore-ai/ExploreAiFeature';
import '../../../css/pm-explore-ai.css';

export default function ExploreAi({ content }: { content: ExploreContent }) {
    const { banner, stats, features: featureSection, cta, notes } = content;
    const { available } = usePageVisibility();
    const { auth, memberShell } = usePage<{ auth: { user: { is_admin?: boolean; onboarding_step: number } | null }; memberShell: unknown }>().props;
    const isMember = Boolean(auth?.user && !auth.user.is_admin && memberShell && auth.user.onboarding_step >= 3);
    const aiFeatures = useMemo(() => featureSection.featureCards.filter(feature => available(isMember && feature.memberHref ? feature.memberHref : feature.href)), [featureSection.featureCards, available, isMember]);
    const defaultOpen = aiFeatures.filter(feature => feature.initiallyOpen === 'yes').map(feature => feature.id);
    const [expanded, setExpanded] = useState(() => new Set(defaultOpen));
    const [active, setActive] = useState(aiFeatures[0]?.id ?? '');
    const pageRef = useRef<HTMLDivElement>(null);

    function openFeature(id: string) {
        setExpanded(previous => previous.has(id) ? previous : new Set([...previous, id]));
        setActive(id);
    }
    useEffect(() => {
        const page = pageRef.current;
        if (!page) return;
        const sections = aiFeatures.flatMap(feature => {
            const element = page.querySelector<HTMLElement>(`#ai-${feature.id}`);
            return element ? [{ id: feature.id, element }] : [];
        });
        if (!sections.length) return;

        const shell = page.closest('.pm-app');
        const header = shell?.querySelector<HTMLElement>('.pm-v2-header, .pm-member-compact-header, .pm-site-header');
        let frame = 0;
        let hashFrame = 0;

        // Follow the reading position, not the largest visible card: expanded
        // articles can be taller than the viewport. Recalculate after reflow.
        function syncSection() {
            frame = 0;
            if (!page) return;
            if (header) {
                const style = window.getComputedStyle(header);
                const top = Number.parseFloat(style.top) || 0;
                const gap = Number.parseFloat(window.getComputedStyle(page).fontSize) || 16;
                const offset = Math.ceil(header.getBoundingClientRect().height + Math.max(0, top) + gap);
                const value = `${offset}px`;
                if (page.style.getPropertyValue('--pm-explore-anchor-offset') !== value) {
                    page.style.setProperty('--pm-explore-anchor-offset', value);
                }
            }
            const readingLine = (Number.parseFloat(window.getComputedStyle(sections[0].element).scrollMarginTop) || 0) + 2;
            let current = sections[0].id;
            for (const section of sections) {
                if (section.element.getBoundingClientRect().top > readingLine) break;
                current = section.id;
            }
            // Compact final cards may never reach the reading line before
            // the document ends (especially in the shorter member footer).
            const last = sections[sections.length - 1];
            const scrollingElement = document.scrollingElement;
            if (scrollingElement && scrollingElement.scrollHeight - scrollingElement.clientHeight - scrollingElement.scrollTop <= 2
                && last.element.getBoundingClientRect().top < window.innerHeight) {
                current = last.id;
            }
            setActive(previous => previous === current ? previous : current);
        }
        function scheduleSync() {
            if (!frame) frame = window.requestAnimationFrame(syncSection);
        }
        function syncHash() {
            const target = sections.find(section => window.location.hash === `#ai-${section.id}`);
            if (!target) { scheduleSync(); return; }
            setExpanded(previous => previous.has(target.id) ? previous : new Set([...previous, target.id]));
            // A direct URL may arrive before Inertia has rendered the anchor.
            window.cancelAnimationFrame(hashFrame);
            hashFrame = window.requestAnimationFrame(() => {
                syncSection();
                target.element.scrollIntoView({ block: 'start' });
                scheduleSync();
            });
        }
        window.addEventListener('scroll', scheduleSync, { passive: true });
        window.addEventListener('resize', scheduleSync);
        window.addEventListener('hashchange', syncHash);
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(scheduleSync);
        observer?.observe(page);
        if (shell) observer?.observe(shell);
        if (header) observer?.observe(header);
        sections.forEach(section => observer?.observe(section.element));
        syncSection();
        syncHash();
        return () => {
            window.removeEventListener('scroll', scheduleSync);
            window.removeEventListener('resize', scheduleSync);
            window.removeEventListener('hashchange', syncHash);
            observer?.disconnect();
            window.cancelAnimationFrame(frame);
            window.cancelAnimationFrame(hashFrame);
            page.style.removeProperty('--pm-explore-anchor-offset');
        };
    }, [aiFeatures, featureSection.enabled]);
    function toggleFeature(id: string) {
        setExpanded(previous => {
            const next = new Set(previous);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    }
    const features = aiFeatures.map(feature => isMember && feature.memberHref ? { ...feature, href: feature.memberHref } : feature);
    const hasFeatures = featureSection.enabled && features.length > 0;
    const linkAvailable = (href: string) => available(href) && (href === '#explore-ai-features' ? hasFeatures
        : !href.startsWith('#ai-') || (hasFeatures && features.some(feature => href === `#ai-${feature.id}`)));
    const pageBanner = { title: banner.breadcrumb || banner.metaTitle, titleId: 'explore-ai-top', showBreadcrumb: !isMember };
    return <PublicLayout active="/explore-ai" siteLayout homePrototype guideLayout banner={pageBanner} memberBanner>
        <Head title={banner.metaTitle}><meta name="description" content={banner.description}/></Head>
        <LegacyPageHeading><PublicPageBanner {...pageBanner}/></LegacyPageHeading>
        <div ref={pageRef} className="pm-explore-ai">
            <div className="pm-explore-wrap pm-explore-content">
                <section className="pm-panel pm-explore-hero" aria-labelledby="explore-ai-title">
                    <div className="pm-explore-hero-grid">
                        <div><p className="pm-explore-eyebrow"><Sparkles size={16} aria-hidden="true"/> {banner.eyebrow}</p>
                            <h2 id="explore-ai-title">{banner.title} <span>{banner.accent}</span></h2><p>{banner.description}</p>
                            <div className="pm-explore-actions">{linkAvailable(banner.primaryHref) && <ExploreAction href={banner.primaryHref}>{banner.primaryLabel}</ExploreAction>}{linkAvailable(banner.secondaryHref) && <ExploreAction href={banner.secondaryHref} outline arrow={false}>{banner.secondaryLabel}</ExploreAction>}</div>
                        </div>
                        <div className="pm-explore-hero-picture"><ExplorePhoto id="exam" image={banner.image} eager/>{linkAvailable(banner.captionHref) && <a href={applicationUrl(banner.captionHref)} onClick={() => { if (banner.captionHref.startsWith('#ai-')) openFeature(banner.captionHref.slice(4)); }} className="pm-explore-hero-caption"><Sparkles size={16} aria-hidden="true"/><span>{banner.caption}</span><ArrowUpRight size={16} aria-hidden="true"/></a>}</div>
                    </div>
                </section>
                {stats.enabled && stats.statistics.length > 0 && <section className="pm-explore-stats" aria-labelledby="explore-ai-stats-title">
                    <h2 id="explore-ai-stats-title">{stats.title}</h2>
                    <div className="pm-explore-stats-grid">{stats.statistics.map((stat, index) => <article className="pm-panel pm-explore-stat" key={index}><strong className="pm-explore-stat-value">{stat.value}</strong><h3>{stat.title}</h3><p>{stat.description}</p>{stat.sourceLabel && stat.sourceHref && <ExploreSource source={{label: stat.sourceLabel, href: stat.sourceHref}}/>}</article>)}</div>
                </section>}
                {hasFeatures && <section id="explore-ai-features" className="pm-explore-features" aria-labelledby="explore-ai-features-title">
                    <h2 id="explore-ai-features-title">{featureSection.title}</h2>
                    <div className="pm-explore-feature-grid">
                        <nav className="pm-panel pm-explore-navigation" aria-label={featureSection.title}>{features.map(feature => { const Icon = exploreIcons[feature.icon] ?? exploreIcons.BookOpen; return <a key={feature.id} href={applicationUrl(`#ai-${feature.id}`)} aria-current={active === feature.id ? 'location' : undefined} onClick={() => openFeature(feature.id)}><Icon size={20} aria-hidden="true"/><span>{feature.label}</span></a>; })}</nav>
                        <div className="pm-explore-feature-list">{features.map(feature => <ExploreAiFeature key={feature.id} feature={feature} labels={featureSection} open={expanded.has(feature.id)} onToggle={() => toggleFeature(feature.id)}/>)}</div>
                    </div>
                </section>}
                {cta.enabled && <section className="pm-panel pm-explore-cta" aria-labelledby="explore-ai-cta-title"><h2 id="explore-ai-cta-title">{cta.title}</h2><p>{cta.description}</p><div className="pm-explore-actions">{linkAvailable(cta.primaryHref) && <ExploreAction href={cta.primaryHref}>{cta.primaryLabel}</ExploreAction>}{linkAvailable(cta.secondaryHref) && <ExploreAction href={cta.secondaryHref} outline arrow={false}>{cta.secondaryLabel}</ExploreAction>}</div></section>}
                {notes.enabled && <div className="pm-explore-notes"><p className="pm-explore-disclaimer">{notes.description}</p><div className="pm-explore-back"><a href="#explore-ai-top">{notes.backLabel}</a></div></div>}
            </div>
        </div>
    </PublicLayout>;
}
