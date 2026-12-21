import type { MemberFeatureAccess } from '@/types/dashboard';

/** Presentation only: the server supplies all permission decisions. */
export function memberRouteAllowed(access: MemberFeatureAccess | undefined, href: string): boolean {
    if (!access) return true;
    const url = new URL(href, 'https://pmwaypoint.local');
    const path = url.pathname.replace(/^\/home(?=\/|$)/, '').replace(/\/+$/, '') || '/';
    const tab = url.searchParams.get('tab');
    if (path === '/dashboard' && url.searchParams.get('growth') === 'milestones' && url.searchParams.get('view') !== 'community') return access.activity !== false;
    if (path === '/exams/pmp/sample') return access.examSample === true;
    if (['/simulators', '/exam-simulator', '/exam-simulator/pmp', '/exam-simulator/pmp/details', '/exams/pmp', '/exams/pmp/enter', '/exams/scrum', '/simulators/scrum', '/dashboard/features/pmp', '/dashboard/features/scrum'].includes(path)) return access.examSimulator;
    if (path === '/learning' || path === '/dashboard/learning') {
        if (tab === 'my-learning') return access.learningProgress !== false;
        if (tab === 'certificates') return access.certificate !== false;
        return access.courseBrowse !== false;
    }
    if (['/learning/my-learning', '/dashboard/learning/my-learning'].includes(path)) return access.learningProgress !== false;
    if (/^\/(?:dashboard\/)?learning\/certificates(?:\/|$)/.test(path)) return access.certificate !== false;
    if (path === '/saved-courses' || /^\/(?:dashboard\/)?learning\/courses\/[^/]+$/.test(path)) return access.courseBrowse !== false;
    if (path === '/interview-preparation') return access.interview !== false;
    if (path.startsWith('/interview-preparation/results')) return access.interviewResults !== false;
    if (path === '/dashboard/features/achievements' || path === '/activity-log') return access.activity !== false;
    if (path === '/dashboard/features/insights') return access.insights !== false;
    if (path === '/dashboard/resume-assistant' || path === '/dashboard/features/resume' || (path === '/settings/profile' && tab === 'assistant')) return access.resume;
    if (path === '/settings/profile') return access.profile !== false;
    if (path === '/settings/account') return access.account !== false;
    if (path === '/daily-challenge' || path === '/dashboard/daily-challenge') return access.daily !== false;
    if (path === '/community' || path === '/saved-posts') return access.community !== false;
    if (/^\/(?:newsroom|newsletter|insights|pm-trends)(?:\/|$)/.test(path)) return access.trends !== false;
    if (path === '/help-center') return access.help !== false;
    return true;
}

export function memberCourseAllowed(access: MemberFeatureAccess | undefined, tier: string): boolean {
    return !access?.courseTiers || access.courseTiers.includes((tier === 'paid' ? 'plus' : tier) as 'free' | 'plus' | 'pro');
}
