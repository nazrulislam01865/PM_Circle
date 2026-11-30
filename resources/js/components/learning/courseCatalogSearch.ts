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
