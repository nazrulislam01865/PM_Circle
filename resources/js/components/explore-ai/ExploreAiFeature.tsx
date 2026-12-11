import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import { ArrowUpRight, Minus, Plus } from 'lucide-react';
import { type ReactNode } from 'react';
import { exploreIcons, type ExploreFeature } from '@/data/explore-ai';
import { HomePhoto } from '@/components/home/v2/HomePhoto';
import type { ReferencePhotoKey } from '@/components/home/v2/reference';

const fallbackPhotos: Record<string, ReferencePhotoKey> = { exam: 'review', resume: 'tutor', interview: 'exam', challenge: 'stakeholder', trends: 'review', courses: 'tutor', events: 'hero-community', moderation: 'moderation' };

export function ExplorePhoto({ id, image, eager = false }: { id: string; image: string | null; eager?: boolean }) {
    return <HomePhoto photo={Object.hasOwn(fallbackPhotos, id) ? fallbackPhotos[id] : 'review'} source={image || (Object.hasOwn(fallbackPhotos, id) ? `/images/home/explore-ai/${id}.webp` : null)} alt="" className="pm-explore-photo" eager={eager}/>;
}

export function ExploreAction({ href, children, outline = false, protectedRoute = false, arrow = true }: { href: string; children: ReactNode; outline?: boolean; protectedRoute?: boolean; arrow?: boolean }) {
    const className = `pm-guide-button${outline ? ' is-outline' : ''}`;
    const content = <>{children}{arrow && <ArrowUpRight size={16} aria-hidden="true"/>}</>;
    return protectedRoute || href.startsWith('#') || href.startsWith('https://') ? <a href={applicationUrl(href)} className={className}>{content}</a> : <Link href={applicationUrl(href)} className={className}>{content}</Link>;
}

export function ExploreSource({ source }: { source: { label: string; href: string } }) {
    return <a className="pm-explore-source" href={applicationUrl(source.href)} target="_blank" rel="noopener noreferrer">{source.label}<ArrowUpRight size={14} aria-hidden="true"/></a>;
}

export function ExploreAiFeature({ feature, open, onToggle, labels }: { feature: ExploreFeature; open: boolean; onToggle: () => void; labels: { whyLabel: string; helpLabel: string; nextLabel: string } }) {
    const Icon = exploreIcons[feature.icon] ?? exploreIcons.BookOpen;
    const Toggle = open ? Minus : Plus;
    return <article className="pm-panel pm-explore-feature" id={`ai-${feature.id}`}>
        <h3 className="pm-explore-feature-heading">
            <button type="button" className="pm-explore-feature-toggle" id={`ai-trigger-${feature.id}`} aria-expanded={open} aria-controls={`ai-panel-${feature.id}`} onClick={onToggle}>
                <span className="pm-explore-feature-copy"><span className="pm-explore-feature-label"><span className="pm-explore-icon"><Icon size={20} aria-hidden="true"/></span>{feature.label}</span><span className="pm-explore-feature-title">{feature.title}</span></span>
                <span className="pm-explore-feature-media"><ExplorePhoto id={feature.id} image={feature.image}/><span className="pm-explore-toggle-icon"><Toggle size={18} aria-hidden="true"/></span></span>
            </button>
        </h3>
        <div id={`ai-panel-${feature.id}`} role="region" aria-labelledby={`ai-trigger-${feature.id}`} hidden={!open} className="pm-explore-feature-body">
            <div><h4>{labels.whyLabel}</h4><p>{feature.why}</p>{feature.sourceLabel && feature.sourceHref && <ExploreSource source={{label: feature.sourceLabel, href: feature.sourceHref}}/>}</div>
            <div><h4>{labels.helpLabel}</h4><ul>{feature.help.map((item, index) => <li key={index}>{item}</li>)}</ul></div>
            <div className="pm-explore-example"><h4>{feature.promptLabel}</h4><p>{feature.prompt}</p></div>
            <div><h4>{labels.nextLabel}</h4><p>{feature.next}</p></div>
            <div><ExploreAction href={feature.href} protectedRoute={feature.href === "/interview-preparation"}>{feature.action}</ExploreAction></div>
        </div>
    </article>;
}
