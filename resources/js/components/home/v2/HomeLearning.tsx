import { usePageVisibility } from '@/components/availability/pageVisibility';
import { Gift } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { HomepagePresentation } from '@/types/homepage-presentation';
import type { RewardPromotionData } from '@/types/reward';
import { useRewardOfferDialog } from '@/components/rewards/RewardOfferDialog';
import { HomePhoto } from './HomePhoto';
import { HomeAction, HomeCarouselControls, HomeSectionTitle, moveCard } from './HomeUi';
import { CatalogCourseTile } from '@/components/learning/PublicCourseCatalog';
import { demoCourseHref, type DemoCourseData } from '@/types/learning';
import { sampleCourses, referencePhotos } from './reference';

export function HomeCertification({ content, promotion }: { content: HomepagePresentation['certification']; promotion: RewardPromotionData | null }) {
    const scroller = useRef<HTMLDivElement>(null);
    const openOffer = useRewardOfferDialog();
    const { available } = usePageVisibility();
    const items = content.items.filter(card => available(card.href));
    if (!items.length) return null;
    return <section className="pm-v2-section pm-v2-certifications pm-v2-container" aria-labelledby="pm-pathway-exams-title" id="pm-v2-exams">
        <HomeSectionTitle id="pm-pathway-exams-title" title={content.heading} description={content.description} action={content.button_label} href={content.button_url}/>
        {promotion && <div className="pm-v2-reward"><div className="pm-v2-reward-icon"><Gift aria-hidden="true"/></div><div>
            <strong>Complete your profile. Get {promotion.discountLabel.replace(/\s+off$/i, '')} off.</strong>
            <p>Complete the required profile fields to receive a discount code for any PMwaypoint Exam Simulator.</p>
        </div><button type="button" className="pm-v2-button" onClick={() => openOffer?.()}>See how it works</button></div>}
        <HomeCarouselControls label="exam cards" previous={() => moveCard(scroller, -1)} next={() => moveCard(scroller, 1)}/>
        <div className="pm-v2-card-track pm-v2-exam-track" ref={scroller} tabIndex={0} role="region" aria-label="Certification simulators">
            {items.map((card, index) => <article className="pm-v2-image-card pm-v2-exam-card" data-home-card key={index}>
                    <HomePhoto photo={card.photo} alt="" className="pm-v2-card-image" source={card.image}/>
                    <div className="pm-v2-card-content"><span className="pm-v2-category">{card.label}</span><h3>{card.title}</h3><p>{card.description}</p>
                        <HomeAction href={card.href} primary={index === 0}>{card.button}</HomeAction>
                    </div></article>)}
        </div>
    </section>;
}

export function HomeCourses({ courses, content, buttonLabel, isDemo }: { courses: DemoCourseData[]; content: HomepagePresentation['courses']; buttonLabel: string; isDemo: boolean }) {
    const [level, setLevel] = useState('All levels');
    const scroller = useRef<HTMLDivElement>(null);
    const isSample = isDemo && courses.length === 0;
    const entries = useMemo<DemoCourseData[]>(() => isSample ? sampleCourses.slice(0, content.limit).map((course, index) => ({
        slug: '', title: course.title, summary: course.summary, level: course.level,
        category: 'Sample course', minutes: course.minutes, thumbnail: index + 1,
        coverUrl: course.photo ? `/images/home/prototype/${referencePhotos[course.photo]}` : null,
        accessTier: 'free', enrolled: false, saved: false,
    })) : courses, [isSample, content.limit, courses]);
    const levels = ['All levels', 'Beginner', 'Intermediate', 'Advanced'];
    for (const course of entries) {
        if (course.level && !levels.some(item => item.toLowerCase() === course.level.toLowerCase())) levels.push(course.level);
    }
    const filtered = useMemo(() => level === 'All levels' ? entries : entries.filter(course => course.level?.toLowerCase() === level.toLowerCase()), [entries, level]);
    return <section className="pm-v2-section pm-v2-container pm-v2-course-section" id="pm-v2-courses" aria-labelledby="pm-v2-course-title">
        <HomeSectionTitle id="pm-v2-course-title" title={content.heading} description={content.description}
            href={content.button_url} action={content.button_label}/>
        <div className="pm-v2-filter-row" role="group" aria-label="Filter courses by experience level">
            {levels.map(option => <button type="button" key={option}
                className={level === option ? 'is-active' : ''} aria-pressed={level === option}
                onClick={() => { setLevel(option); scroller.current?.scrollTo({ left: 0, behavior: 'smooth' }); }}>{option}</button>)}
        </div>
        <HomeCarouselControls label="courses" previous={() => moveCard(scroller, -1)} next={() => moveCard(scroller, 1)}/>
        {isSample && <p className="sr-only">Sample course previews. See the course library for currently available courses.</p>}
        <div className="pm-guide-public-shell">
            <div className="pm-v2-card-track pm-v2-course-track pm-learn-v3" ref={scroller} tabIndex={0} role="region" aria-label="Courses">
                {filtered.map((course, index) => <CatalogCourseTile key={course.slug || `${course.title}-${index}`} course={course}
                    href={course.slug ? demoCourseHref(course.slug) : '/learning'} buttonLabel={buttonLabel}/>)}
            </div>
        </div>
        {filtered.length === 0 && <p className="pm-v2-empty">{content.empty_message}</p>}
    </section>;
}
