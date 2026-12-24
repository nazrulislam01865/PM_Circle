import catalogDefaults from '@/data/simulator-catalog.json';
import { applicationUrl } from '@/lib/application-url';
import { usePageVisibility } from '@/components/availability/pageVisibility';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { LegacyPageHeading } from '@/components/pm/PublicPageBanner';
import { Link } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, Gift } from 'lucide-react';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { RewardPromotionData } from '@/types/reward';
import { useRewardOfferDialog } from '@/components/rewards/RewardOfferDialog';

type Area = 'Project Management' | 'Agile & Scrum' | 'Business Analysis';
type Availability = 'Available' | 'Preview';
type Access = 'Free' | 'Paid';

type Simulator = {
    code: string;
    title: string;
    area: Area;
    availability: Availability;
    access: readonly Access[];
    summary: string;
    topics: string;
    image: string;
    imageAlt: string;
    href: string;
};

// Routes, module visibility, classifications and offer eligibility remain application-owned.
const definitions = [
    { section: 'pmp', code: 'PMP', area: 'Project Management', availability: 'Available', access: ['Paid'], fallbackImage: '/images/home/prototype/exam.webp', href: '/exam-simulator/pmp/details' },
    { section: 'csm', code: 'CSM', area: 'Agile & Scrum', availability: 'Preview', access: ['Paid'], fallbackImage: '/images/home/prototype/scrum.webp', href: '/simulators/scrum' },
    { section: 'pba', code: 'PMI-PBA', area: 'Business Analysis', availability: 'Preview', access: ['Paid'], fallbackImage: '/images/home/prototype/stakeholder.webp', href: '/simulators/business-analysis' },
    { section: 'capm', code: 'CAPM', area: 'Project Management', availability: 'Preview', access: ['Free'], fallbackImage: '/images/home/prototype/foundations.webp', href: '/simulators/capm' },
    { section: 'acp', code: 'PMI-ACP', area: 'Agile & Scrum', availability: 'Preview', access: ['Paid'], fallbackImage: '/images/home/prototype/hero-community.webp', href: '/simulators/pmi-acp' },
] as const;
type CatalogContent = typeof catalogDefaults;
type ReviewKey = 'review-1' | 'review-2' | 'review-3' | 'review-4' | 'review-5';
const CatalogContext = createContext<CatalogContent>(catalogDefaults);
export const SimulatorCatalogProvider = CatalogContext.Provider;
type Filters = { query: string; area: string; availability: string; access: string };
const emptyFilters: Filters = { query: '', area: '', availability: '', access: '' };

/** The same blue/outline action family is reused across catalog cards and controls. */
function CatalogAction({ href, children, primary = false }: { href: string; children: ReactNode; primary?: boolean }) {
    return <Link href={applicationUrl(href)} className={`pm-sim-action${primary ? ' is-primary' : ''}`}>{children}</Link>;
}

function SimulatorCard({ simulator }: { simulator: Simulator }) {
    const { listing, filters } = useContext(CatalogContext);
    return <article className="pm-sim-card">
        <div className="pm-sim-card-photo">
            <img src={applicationUrl(simulator.image)} alt={simulator.imageAlt || ''} width={480} height={190} loading="lazy" decoding="async" />
            <span className="pm-sim-photo-label">{simulator.code}</span>
        </div>
        <div className="pm-sim-card-copy">
            <div className="pm-sim-card-tags">
                <span className="pm-sim-chip is-area">{({ 'Project Management': filters.areaProject, 'Agile & Scrum': filters.areaAgile, 'Business Analysis': filters.areaBusiness })[simulator.area]}</span>
                <span className={`pm-sim-chip ${simulator.availability === 'Available' ? 'is-available' : 'is-preview'}`}>{simulator.availability === 'Available' ? filters.statusAvailable : filters.statusPreview}</span>
                {simulator.access.map(access => <span className={`pm-sim-chip ${access === 'Free' ? 'is-free' : 'is-paid'}`} key={access}>{access === 'Free' ? filters.accessFree : filters.accessPaid}</span>)}
            </div>
            <h3>{simulator.title}</h3>
            <p>{simulator.summary}</p>
            <p className="pm-sim-topics">{simulator.topics}</p>
            <CatalogAction href={simulator.href}>{listing.detailsLabel}</CatalogAction>
        </div>
    </article>;
}

function SimulatorFilters({ filters, onChange }: { filters: Filters; onChange: (next: Filters) => void }) {
    const copy = useContext(CatalogContext).filters;
    return <div className="pm-sim-filters" role="search" aria-label={copy.searchGroupLabel}>
        <div className="pm-sim-filter-field">
            <label htmlFor="pm-sim-search">{copy.searchLabel}</label>
            <input id="pm-sim-search" type="search" value={filters.query} onChange={event => onChange({ ...filters, query: event.target.value })} placeholder={copy.searchPlaceholder} />
        </div>
        <div className="pm-sim-filter-field">
            <label htmlFor="pm-sim-area">{copy.areaLabel}</label>
            <PMDropdown id="pm-sim-area" value={filters.area || 'all'} required placeholder={copy.allAreas}
                onValueChange={value => onChange({ ...filters, area: value === 'all' ? '' : value })}
                options={[{value: 'all', label: copy.allAreas}, {value: 'Project Management', label: copy.areaProject}, {value: 'Agile & Scrum', label: copy.areaAgile}, {value: 'Business Analysis', label: copy.areaBusiness}]} />
        </div>
        <div className="pm-sim-filter-field">
            <label htmlFor="pm-sim-availability">{copy.availabilityLabel}</label>
            <PMDropdown id="pm-sim-availability" value={filters.availability || 'all'} required placeholder={copy.allStatuses}
                onValueChange={value => onChange({ ...filters, availability: value === 'all' ? '' : value })}
                options={[{value: 'all', label: copy.allStatuses}, {value: 'Available', label: copy.statusAvailable}, {value: 'Preview', label: copy.statusPreview}]} />
        </div>
        <div className="pm-sim-filter-field">
            <label htmlFor="pm-sim-access">{copy.accessLabel}</label>
            <PMDropdown id="pm-sim-access" value={filters.access || 'all'} required placeholder={copy.allAccess}
                onValueChange={value => onChange({ ...filters, access: value === 'all' ? '' : value })}
                options={[{value: 'all', label: copy.allAccess}, {value: 'Free', label: copy.accessFree}, {value: 'Paid', label: copy.accessPaid}]} />
        </div>
    </div>;
}

function PmpSpotlight() {
    const copy = useContext(CatalogContext).spotlight;
    const benefits = [1, 2, 3, 4, 5].map(n => [(copy[`benefitTitle${n}` as keyof typeof copy] === '3,000+ practice questions' ? 'Practice questions' : copy[`benefitTitle${n}` as keyof typeof copy]), copy[`benefitDescription${n}` as keyof typeof copy]]);
    return <section className="pm-sim-spotlight" aria-labelledby="pm-sim-spotlight-title">
        <img className="pm-sim-spotlight-photo" src={copy.image || "/images/home/prototype/exam.webp"} alt={copy.imageAlt} width={450} height={600} loading="lazy" decoding="async" />
        <div className="pm-sim-spotlight-copy">
            <h2 id="pm-sim-spotlight-title">{copy.title}</h2>
            <div className="pm-sim-spotlight-benefits">{benefits.map(([title, description]) => <div key={title} className="pm-sim-spotlight-benefit"><h3>{title}</h3><p>{description}</p></div>)}</div>
            <CatalogAction href="/exam-simulator/pmp/details" primary>{copy.buttonLabel}</CatalogAction>
        </div>
    </section>;
}

function LearnerReviews() {
    const content = useContext(CatalogContext);
    const { reviews: copy } = content;
    const sampleReviews = [1, 2, 3, 4, 5].map(id => ({ ...content[`review-${id}` as ReviewKey], id }))
        .filter(review => review.name.trim() && review.quote.trim() && !/^Sample learner [1-5]$/i.test(review.name.trim()));
    const [start, setStart] = useState(0);
    const lastStart = Math.max(0, sampleReviews.length - 3);
    if (!sampleReviews.length) return null;
    return <section className="pm-sim-reviews" aria-labelledby="pm-sim-reviews-heading">
        <div className="pm-sim-section-row"><div><h2 id="pm-sim-reviews-heading">{copy.title}</h2><p> {copy.description === catalogDefaults.reviews.description ? '' : copy.description}</p></div>
        </div>
        <div className="pm-sim-review-grid">{sampleReviews.slice(start, start + 3).map(review => <article className="pm-sim-review-card" key={review.id}>
            <span className="pm-sim-quote" aria-hidden="true">“</span>
            <p>{review.quote}</p>
            <div className="pm-sim-review-author"><span className="pm-sim-review-avatar">{review.initials}</span><div><strong>{review.name}</strong><span>{review.subtitle}</span></div></div>
        </article>)}</div>
        <div className="pm-sim-pagination" aria-label={copy.paginationLabel}>
            <button type="button" aria-label={copy.previousLabel} onClick={() => setStart(current => Math.max(0, current - 1))} disabled={start === 0}><ChevronLeft aria-hidden="true" size={18}/></button>
            <span aria-live="polite">{start + 1}–{Math.min(start + 3, sampleReviews.length)} of {sampleReviews.length}</span>
            <button type="button" aria-label={copy.nextLabel} onClick={() => setStart(current => Math.min(lastStart, current + 1))} disabled={start === lastStart}><ChevronRight aria-hidden="true" size={18}/></button>
        </div>
    </section>;
}

/** UI-only prototype catalog: filtering is local and never queries restricted exam data. */
export function SimulatorCatalog({ promotion }: { promotion: RewardPromotionData | null }) {
    const { available } = usePageVisibility();
    const [filters, setFilters] = useState<Filters>(emptyFilters);
    const openOffer = useRewardOfferDialog();
    const content = useContext(CatalogContext);
    const { banner, listing, filters: copy, reward } = content;
    const prototypeSimulators = useMemo<Simulator[]>(() => definitions.map(definition => {
        const editable = content[definition.section];
        return { ...definition, ...editable, image: editable.image || definition.fallbackImage };
    }), [content]);
    const filtered = useMemo(() => prototypeSimulators.filter(simulator => {
        const query = filters.query.trim().toLocaleLowerCase();
        return available(simulator.href) && (!query || [simulator.code, simulator.title, simulator.area, simulator.summary, simulator.topics].join(' ').toLocaleLowerCase().includes(query))
            && (!filters.area || simulator.area === filters.area)
            && (!filters.availability || simulator.availability === filters.availability)
            && (!filters.access || simulator.access.includes(filters.access as Access));
    }), [filters, available, prototypeSimulators]);
    const showSpotlight = filtered.some(simulator => simulator.code === 'PMP');

    return <div className="pm-simulators-page">
        <LegacyPageHeading><section className="pm-sim-banner" aria-labelledby="pm-sim-page-title"><div className="pm-v2-container">
            <nav className="pm-sim-breadcrumb" aria-label="Breadcrumb"><Link href={applicationUrl("/")}>{banner.homeLabel}</Link><span aria-hidden="true">/</span><span aria-current="page">{banner.title}</span></nav>
            <h1 id="pm-sim-page-title">{banner.title}</h1>
            <p>{banner.description}</p>
        </div></section></LegacyPageHeading>
        <div className="pm-sim-main">
            {promotion && <aside className="pm-sim-reward" aria-label="Profile completion offer"><span className="pm-sim-reward-icon">{reward.iconImage ? <img src={reward.iconImage} alt="" width={20} height={20}/> : <Gift aria-hidden="true" size={20}/>}</span>
                <div><strong>{reward.title.replace('{discount}', promotion.discountLabel)}</strong><p>{reward.description}</p></div>
                <button type="button" className="pm-sim-action" onClick={() => openOffer?.()}>{reward.buttonLabel}</button>
            </aside>}
            <div className="pm-sim-section-row pm-sim-catalog-heading"><h2>{listing.title}</h2><Link href={applicationUrl("/pricing")}>{listing.compareLabel}</Link></div>
            <SimulatorFilters filters={filters} onChange={setFilters}/>
            {Object.values(filters).some(Boolean) && <div className="pm-sim-clear-row"><button type="button" className="pm-sim-action" onClick={() => setFilters(emptyFilters)}>{copy.clearLabel}</button></div>}
            {filtered.length ? <>
                <div className="pm-sim-card-grid">{filtered.slice(0, 3).map(simulator => <SimulatorCard key={simulator.code} simulator={simulator}/>)}</div>
                {showSpotlight && <PmpSpotlight/>}
                {filtered.length > 3 && <div className="pm-sim-card-grid pm-sim-last-row">{filtered.slice(3).map(simulator => <SimulatorCard key={simulator.code} simulator={simulator}/>)}</div>}
            </> : <div className="pm-sim-no-results" role="status"><h3>{copy.emptyTitle}</h3><p>{copy.emptyDescription}</p><button type="button" className="pm-sim-action" onClick={() => setFilters(emptyFilters)}>{copy.clearLabel}</button></div>}
            <LearnerReviews/>
        </div>
    </div>;
}
