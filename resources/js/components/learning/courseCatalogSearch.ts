import type { DemoCourseData } from '@/types/learning';

/** Use the existing catalog search for topic links in both course workspaces. */
export function courseTopicHref(root: string, topic: string): string {
    const params = new URLSearchParams({ search: topic });
    if (root === '/dashboard/learning') params.set('tab', 'courses');
    return `${root}?${params.toString()}`;
}

/** Search the existing public card fields plus the admin-managed topic tags. */
export function matchesCourseSearch(course: Pick<DemoCourseData, 'title' | 'summary' | 'category' | 'level' | 'topicTags'>, search: string): boolean {
    const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
    const query = normalize(search);
    return !query || normalize([course.title, course.summary, course.category, course.level, ...(course.topicTags ?? [])].join(' ')).includes(query);
}

export type CatalogChoice = { value: string; label: string };
export type CatalogFilterSelection = { level: string; topic: string; goal: string; weeklyHours: string; access: 'all' | 'free' | 'paid' };

// Stable values and original dialog labels, shared by the dialog and active filter summary.
export const LEARNING_GOAL_OPTIONS: CatalogChoice[] = [
    { value: 'all', label: 'Any learning goal' },
    { value: 'fundamentals', label: 'Understand the fundamentals' },
    { value: 'practical', label: 'Improve practical project skills' },
    { value: 'exam', label: 'Prepare for an exam or certification' },
    { value: 'career', label: 'Advance my career' },
];
export const WEEKLY_HOUR_OPTIONS: CatalogChoice[] = [
    { value: 'all', label: 'Any study time' },
    ...[1, 2, 3, 5, 10].map(hours => ({ value: String(hours), label: `${hours} ${hours === 1 ? 'hour' : 'hours'}` })),
];

/** Match declared public course information, not inferred or AI-generated objectives. */
export function matchesCourseGoal(course: Pick<DemoCourseData, 'title' | 'summary' | 'category' | 'level' | 'topicTags' | 'objectives'>, goal: string): boolean {
    if (goal === 'all') return true;
    const text = [course.title, course.summary, course.category, ...(course.topicTags ?? []), ...(course.objectives ?? [])].join(' ');
    switch (goal) {
        case 'fundamentals':
            return course.level.trim().toLowerCase() === 'beginner' || /\b(?:fundamentals?|foundations?|basics?|intro(?:duction|ductory)?|essentials?|beginner)\b/i.test(text);
        case 'practical':
            return /\b(?:practical|hands[- ]on|practi[cs](?:e|es|ing)|appl(?:y|ies|ied|ication)|implement(?:ation|ing)?|exercises?|case stud(?:y|ies)|simulations?)\b/i.test(text);
        case 'exam':
            return /\b(?:exams?|certification|pmp|csm|capm|psm|exam prep(?:aration)?)\b/i.test(text);
        case 'career':
            return /\b(?:careers?|professional growth|professional development|career development|leadership|interview(?:s|ing)?|resume|job readiness|promotion)\b/i.test(text);
        default:
            return false;
    }
}

/** A selected weekly budget means the estimated course fits within one week. */
export function matchesCourseWeeklyHours(course: Pick<DemoCourseData, 'minutes'>, weeklyHours: string): boolean {
    if (weeklyHours === 'all') return true;
    return WEEKLY_HOUR_OPTIONS.some(option => option.value === weeklyHours)
        && Number.isFinite(course.minutes) && course.minutes > 0 && course.minutes <= Number(weeklyHours) * 60;
}

/** Include active master categories, even without courses, and keep existing published categories filterable. */
export function catalogTopicOptions(master: CatalogChoice[], published: string[]): CatalogChoice[] {
    const options = new Map<string, string>();
    for (const category of master) {
        if (category.value && category.value !== 'All topics') options.set(category.value, category.label);
    }
    for (const category of published) {
        if (category && category !== 'All topics' && !options.has(category)) options.set(category, category);
    }
    return [{ value: 'All topics', label: 'All topics' }, ...Array.from(options, ([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label))];
}
