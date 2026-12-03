import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { aiFeatures, exploreStats } from '@/data/explore-ai';
import { ExploreAction, ExploreAiFeature, ExplorePhoto, ExploreSource } from '@/components/explore-ai/ExploreAiFeature';
import '../../../css/pm-explore-ai.css';

const description = 'Find out why you missed a PMP® practice question. Get feedback on an interview answer. Make your résumé clearer using the experience you already have. PMWaypoint brings exam preparation, courses, career tools, and a professional community together, with AI assistance where it helps you take the next step.';
const defaultOpen = ['exam', 'resume', 'interview', 'challenge'];

export default function ExploreAi() {
    const { auth, memberShell } = usePage<{ auth: { user: { is_admin?: boolean; onboarding_step: number } | null }; memberShell: unknown }>().props;
    const [expanded, setExpanded] = useState(() => new Set(defaultOpen));
    const [active, setActive] = useState('exam');
    const pageRef = useRef<HTMLDivElement>(null);
    const isMember = Boolean(auth?.user && !auth.user.is_admin && memberShell && auth.user.onboarding_step >= 3);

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
    }, []);
    function toggleFeature(id: string) {
        setExpanded(previous => {
            const next = new Set(previous);
            if (next.has(id)) next.delete(id); else next.add(id);
            return next;
        });
    }
    const features = aiFeatures.map(feature => feature.id === 'resume' && isMember ? { ...feature, href: '/dashboard/resume-assistant' } : feature);
    return <PublicLayout active="/explore-ai" siteLayout homePrototype guideLayout>
        <Head title="Explore AI tools"><meta name="description" content={description}/></Head>
        <div ref={pageRef} className="pm-explore-ai" id="explore-ai-top">
            <section className="pm-explore-hero" aria-labelledby="explore-ai-title">
                <div className="pm-explore-wrap">
                    {!isMember && <nav className="pm-sim-breadcrumb" aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true">/</span><span aria-current="page">Explore AI tools</span></nav>}
                    <div className="pm-explore-hero-grid">
                        <div><p className="pm-explore-eyebrow"><Sparkles size={16} aria-hidden="true"/> AI at PMWaypoint</p>
                            <h1 id="explore-ai-title">Learn, practise, and prepare for <span>your next step.</span></h1><p>{description}</p>
                            <div className="pm-explore-actions"><ExploreAction href="/exam-simulator/pmp">Explore the PMP® Exam Simulator</ExploreAction><ExploreAction href="#explore-ai-features" outline arrow={false}>See All AI Features</ExploreAction></div>
                        </div>
                        <div className="pm-explore-hero-picture"><ExplorePhoto id="exam" eager/><a href="#ai-exam" onClick={() => openFeature('exam')} className="pm-explore-hero-caption"><Sparkles size={16} aria-hidden="true"/><span>AI-assisted exam review</span><ArrowUpRight size={16} aria-hidden="true"/></a></div>
                    </div>
                </div>
            </section>
            <div className="pm-explore-wrap pm-explore-content">
                <section className="pm-explore-stats" aria-labelledby="explore-ai-stats-title">
                    <h2 id="explore-ai-stats-title">The numbers behind what you can do here</h2>
                    <div className="pm-explore-stats-grid">{exploreStats.map(stat => <article className="pm-panel pm-explore-stat" key={stat.title}><strong className="pm-explore-stat-value">{stat.value}</strong><h3>{stat.title}</h3><p>{stat.description}</p>{stat.source && <ExploreSource source={stat.source}/>}</article>)}</div>
                </section>
                <section id="explore-ai-features" className="pm-explore-features" aria-labelledby="explore-ai-features-title">
                    <h2 id="explore-ai-features-title">Explore AI features</h2>
                    <div className="pm-explore-feature-grid">
                        <nav className="pm-panel pm-explore-navigation" aria-label="AI features">{features.map(feature => { const Icon = feature.icon; return <a key={feature.id} href={`#ai-${feature.id}`} aria-current={active === feature.id ? 'location' : undefined} onClick={() => openFeature(feature.id)}><Icon size={20} aria-hidden="true"/><span>{feature.label}</span></a>; })}</nav>
                        <div className="pm-explore-feature-list">{features.map(feature => <ExploreAiFeature key={feature.id} feature={feature} open={expanded.has(feature.id)} onToggle={() => toggleFeature(feature.id)}/>)}</div>
                    </div>
                </section>
                <section className="pm-panel pm-explore-cta" aria-labelledby="explore-ai-cta-title"><h2 id="explore-ai-cta-title">Start with something you’re working on</h2><p>Studying for PMP®? Revisit a question you missed. Applying for a role? Improve one résumé bullet or practise an interview answer. Facing a decision at work? Try a community challenge and see how other members reason through it.</p><div className="pm-explore-actions"><ExploreAction href="/exam-simulator/pmp">Start PMP® Practice</ExploreAction><ExploreAction href="/daily-challenge" outline arrow={false}>Try Today’s Challenge</ExploreAction></div></section>
                <p className="pm-explore-disclaimer">AI can miss context or make mistakes. Check important details against the original source and review suggestions before you use them. Availability depends on your plan and platform settings.</p>
                <div className="pm-explore-back"><a href="#explore-ai-top">Back to top ↑</a></div>
            </div>
        </div>
    </PublicLayout>;
}
