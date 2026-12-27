import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl } from '@/lib/application-url';
import { CourseAiNote } from './CourseAiNote';
import { BrowseCourseCard } from './BrowseCourseCard';
import { courseActionError } from './courseActionError';
import { memberCourseAllowed } from '@/components/dashboard/memberAccess';
import type { DashboardShellData } from '@/types/dashboard';
export { CatalogCourseTile } from './CatalogCourseTile';
import { catalogTopicOptions, matchesCourseSearch, matchesCourseGoal, matchesCourseWeeklyHours, LEARNING_GOAL_OPTIONS, WEEKLY_HOUR_OPTIONS, type CatalogChoice, type CatalogFilterSelection } from './courseCatalogSearch';
import type { CatalogSettings } from '@/components/learning/catalogSettings';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { LegacyPageHeading } from '@/components/pm/PublicPageBanner';
import { Pagination } from '@/components/pm/Pagination';
import { MobileFilterPanel } from '@/components/pm/MobileFilterPanel';
import { Head, Link, router } from '@inertiajs/react';
import { useMemo, useRef, useState } from 'react';
import { StartingPoint } from './StartingPoint';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import type { DemoCourseData } from '@/types/learning';
import { demoCourseHref } from '@/types/learning';
import type { RewardPromotionData } from '@/types/reward';

const BROWSE_PAGE_SIZE = 8;
type Topic = string;
type Access = CatalogFilterSelection['access'];
const ACCESS_OPTIONS: CatalogChoice[] = [{value: 'all', label: 'All courses'}, {value: 'free', label: 'Free'}, {value: 'paid', label: 'Paid'}];
const categories = (courses: DemoCourseData[]) => [...new Set(courses.map(course => course.category).filter(Boolean))].sort((a,b) => a.localeCompare(b));
function matchesTopic(course: DemoCourseData, topic: Topic): boolean {
    return topic === 'All topics' || course.category === topic;
}

/** Shared Browse courses content; PublicLayout selects the existing guest/member shell. */
export function PublicCourseCatalog({ courses, courseCategories = [], memberView = false, isMember = memberView, settings }: { courses: DemoCourseData[]; courseCategories: CatalogChoice[]; memberView?: boolean; isMember?: boolean; settings: CatalogSettings }) {
    const { url: pageUrl, props: { rewardPromotion, auth, memberShell } } = usePage<{ rewardPromotion?: RewardPromotionData | null; auth?: { user?: { is_admin?: boolean; settings?: { learning_interest?: string } } | null }; memberShell?: DashboardShellData | null }>();
    const courseHref = (slug: string) => memberView ? `/dashboard/learning/courses/${encodeURIComponent(slug)}` : demoCourseHref(slug);
    const interest = auth?.user?.settings?.learning_interest;
    const [search, setSearch] = useState(() => new URLSearchParams(pageUrl.split('?')[1] || '').get('search') || '');
    const [topic, setTopic] = useState<Topic>('All topics');
    const [level, setLevel] = useState('all');
    const [goal, setGoal] = useState('all');
    const [weeklyHours, setWeeklyHours] = useState('all');
    const [access, setAccess] = useState<Access>('all');
    const [sort, setSort] = useState('recommended');
    const [page, setPage] = useState(1);
    const [savingSlug, setSavingSlug] = useState<string | null>(null);
    const [bookmarkError, setBookmarkError] = useState<{ slug: string; message: string } | null>(null);
    const saveLock = useRef(false);
    const featureAccess = memberShell?.featureAccess;
    const canBookmark = isMember && featureAccess?.courseBrowse !== false;
    const toggleBookmark = (course: DemoCourseData) => {
        if (!canBookmark || saveLock.current) return;
        saveLock.current = true;
        setSavingSlug(course.slug);
        setBookmarkError(null);
        const fail = (message: string) => setBookmarkError({ slug: course.slug, message });
        router.visit(applicationUrl(`${demoCourseHref(course.slug)}/save`), {
            method: course.saved ? 'delete' : 'post',
            preserveScroll: true,
            preserveState: true,
            only: ['courses'],
            onError: () => fail('Unable to update the saved course. Please try again.'),
            onHttpException: response => { fail(courseActionError(response.status)); return false; },
            onNetworkError: () => { fail('Connection failed. Check your connection and try again.'); return false; },
            onFinish: () => { saveLock.current = false; setSavingSlug(null); },
        });
    };

    const topicLabels = useMemo(() => ['All topics', ...categories(courses).filter(category => category !== 'All topics')], [courses]);
    const levels = useMemo(() => [...new Set(courses.map(course => course.level))].filter(Boolean), [courses]);
    const topicOptions = useMemo(() => catalogTopicOptions(courseCategories, topicLabels), [courseCategories, topicLabels]);
    const levelOptions = useMemo(() => [{value: 'all', label: 'All levels'}, ...levels.map(value => ({value, label: value}))], [levels]);
    const applyStartingPoint = (filters: CatalogFilterSelection) => {
        setLevel(filters.level); setTopic(filters.topic); setAccess(filters.access); setGoal(filters.goal); setWeeklyHours(filters.weeklyHours); setPage(1);
    };
    const changeTopic = (value: Topic) => { setTopic(value); setPage(1); };
    const clear = () => { setSearch(''); setTopic('All topics'); setLevel('all'); setAccess('all'); setGoal('all'); setWeeklyHours('all'); setSort('recommended'); setPage(1); };
    const filtered = useMemo(() => {
        const result = courses.filter(course => matchesCourseSearch(course, search)
            && matchesTopic(course, topic) && (level === 'all' || course.level === level)
            && matchesCourseGoal(course, goal) && matchesCourseWeeklyHours(course, weeklyHours)
            && (access === 'all' || (access === 'free' ? course.accessTier === 'free' : course.accessTier !== 'free')));
        if (sort === 'recommended' && interest) {
            const matches = (course: DemoCourseData) => course.category.toLowerCase() === interest.toLowerCase();
            result.sort((a, b) => Number(matches(b)) - Number(matches(a)));
        }
        if (sort === 'title') result.sort((a, b) => a.title.localeCompare(b.title));
        if (sort === 'shortest') result.sort((a, b) => a.minutes - b.minutes);
        if (sort === 'longest') result.sort((a, b) => b.minutes - a.minutes);
        return result;
    }, [courses, search, topic, level, access, goal, weeklyHours, sort, interest]);
    const pageSize = BROWSE_PAGE_SIZE;
    const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
    const currentPage = Math.min(page, pageCount);
    const shown = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    return <PublicLayout siteLayout homePrototype guideLayout homeOfferLabel={rewardPromotion?.discountLabel} banner={{title: settings.title, currentLabel: 'Browse courses', parents: [{label: 'Learn & Practice', href: isMember ? '/dashboard/learning' : '/learning'}], description: settings.description, titleId: 'pm-learn-v3-heading'}}>
        <Head title={`${settings.title} | PMwaypoint`}><meta name="description" content={settings.description} /></Head>
        <div className="pm-learn-v3">
            <LegacyPageHeading><section className="pm-learn-v3-banner" aria-labelledby="pm-learn-v3-heading"><div className="pm-learn-v3-wrap">
                <nav aria-label="Breadcrumb" className="pm-learn-v3-crumb"><Link href={applicationUrl(memberView ? '/dashboard' : '/')}>Home</Link><span aria-hidden="true">/</span><span>Learn &amp; Practice</span><span aria-hidden="true">/</span><span aria-current="page">Browse courses</span></nav>
                <h1 id="pm-learn-v3-heading">{settings.title}</h1>
                <p>{settings.description}</p>
            </div></section></LegacyPageHeading>
            <div className="pm-learn-v3-wrap pm-learn-v3-main">
                {settings.starting_enabled && <StartingPoint settings={settings} filters={{ level, topic, goal, weeklyHours, access }} levelOptions={levelOptions} topicOptions={topicOptions} accessOptions={ACCESS_OPTIONS} onApply={applyStartingPoint}/>}
                {settings.topics_enabled && <nav className="pm-learn-v3-topics" aria-label="Filter by course topic">{topicLabels.map(label => <button type="button" key={label} aria-pressed={topic === label} className={`pm-learn-v3-chip${topic === label ? ' is-active' : ''}`} onClick={() => changeTopic(label)}>{label}</button>)}</nav>}
                <div className="pm-learn-v3-content">
                    <MobileFilterPanel className="pm-learn-v3-sidebar" label="Filters" activeCount={Number(level !== 'all') + Number(topic !== 'All topics') + Number(access !== 'all') + Number(goal !== 'all') + Number(weeklyHours !== 'all') + Number(!!search.trim()) + Number(sort !== 'recommended')}>
                        <label className="pm-guide-field-label" htmlFor="pm-learn-search">Search courses
                            <input id="pm-learn-search" className="pm-guide-control" type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder={settings.search_placeholder} /></label>
                        <AdminChoice id="pm-learn-level" label="Career level" value={level} options={levelOptions} onChange={value => { setLevel(value); setPage(1); }} />
                        <AdminChoice id="pm-learn-topic" label="Topic" value={topic} options={topicOptions} onChange={value => changeTopic(value as Topic)} />
                        <AdminChoice id="pm-learn-access" label="Access" value={access} options={ACCESS_OPTIONS} onChange={value => { setAccess(value as Access); setPage(1); }} />
                        <AdminChoice id="pm-learn-sort" label="Sort by" value={sort} options={[{value: 'recommended', label: 'Recommended'}, {value: 'title', label: 'Title A–Z'}, {value: 'shortest', label: 'Shortest first'}, {value: 'longest', label: 'Longest first'}]} onChange={value => { setSort(value); setPage(1); }} />
                        <button className="pm-learn-v3-clear" type="button" onClick={clear}>Clear all</button>
                    </MobileFilterPanel>
                    <section className={`pm-learn-v3-results${isMember ? '' : ' pm-learn-v3-results--public'}`} aria-label="Available learning courses">
                        {(goal !== 'all' || weeklyHours !== 'all') && <p className="pm-learn-v3-meta pm-learn-v3-active-preferences" aria-live="polite">
                            {[
                                goal !== 'all' ? `Learning goal: ${LEARNING_GOAL_OPTIONS.find(option => option.value === goal)?.label ?? ''}` : null,
                                weeklyHours !== 'all' ? `Study time: up to ${WEEKLY_HOUR_OPTIONS.find(option => option.value === weeklyHours)?.label ?? ''} per week` : null,
                            ].filter(Boolean).join(' · ')}
                        </p>}
                        <CourseAiNote/>
                        {shown.length ? <div className="pm-learn-v3-rows pm-browse-course-grid">{shown.map(course => {
                            const allowed = isMember && !!featureAccess?.courseTiers && featureAccess.courseBrowse !== false && memberCourseAllowed(featureAccess, course.accessTier);
                            const presentedCourse = !course.coverUrl && settings.fallback_cover ? {...course, coverUrl:settings.fallback_cover} : course;
                            return <BrowseCourseCard key={course.slug} course={presentedCourse} href={courseHref(course.slug)}
                                included={allowed} locked={isMember && !allowed}
                                bookmark={canBookmark ? {
                                    onToggle: () => toggleBookmark(course), disabled: savingSlug !== null, pending: savingSlug === course.slug,
                                    error: bookmarkError?.slug === course.slug ? bookmarkError.message : undefined,
                                } : isMember || auth?.user?.is_admin ? null : { signInHref: auth?.user ? '/join/step/2' : '/login' }}/>
                        })}</div>
                            : <div className="pm-learn-v3-empty"><h3>{settings.empty_title}</h3><p>{settings.empty_description}</p><button className="pm-guide-button is-outline" type="button" onClick={clear}>Clear filters</button></div>}
                        <Pagination current={currentPage} last={pageCount} label="Course pages" onPageChange={setPage}/>
                    </section>
                </div>

            </div>
        </div>
    </PublicLayout>;
}
