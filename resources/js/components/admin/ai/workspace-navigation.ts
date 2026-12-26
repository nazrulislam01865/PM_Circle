import { Activity, BarChart3, BookOpen, CalendarDays, ClipboardCheck, FileText, GitFork, History, KeyRound, Languages, Layers, LayoutDashboard, Mic, Newspaper, Server, Settings2, Wallet } from 'lucide-react';

const base = '/admin/ai/workspace';

// Keep the original destinations searchable and independently addressable.
export const aiWorkspaceLinks = [
    { key: 'overview', title: 'AI Overview', icon: LayoutDashboard },
    { key: 'providers', title: 'AI Providers', icon: Server },
    { key: 'keys', title: 'API Key Management', icon: KeyRound },
    { key: 'models', title: 'AI Models', icon: Layers },
    { key: 'features', title: 'Feature Configuration', icon: GitFork },
    { key: 'budget', title: 'Spending limits', icon: Wallet },
    { key: 'usage', title: 'Usage & Analytics', icon: BarChart3 },
    { key: 'health', title: 'Health & Monitoring', icon: Activity },
    { key: 'audit', title: 'Audit Logs', icon: History },
].map(item => ({ ...item, href: `${base}/${item.key}` }));

export const requestAllowanceDestination = {
    group: 'limits', title: 'Request allowances', href: '/admin/ai/usage-management?tab=requests', icon: CalendarDays,
    description: 'Set daily, weekly or monthly AI limits for Free members and adjust an individual member’s allowance.',
};
export function canSeeRequestAllowances(can: (permission: string) => boolean) {
    return can('ai_usage.view') && (can('ai_usage.manage') || can('ai_usage.assign') || (can('ai_credits.view') && can('ai_credits.assign')));
}

export const aiSettingsLinks = [
    requestAllowanceDestination,
    { group: 'assistants', title: 'Course AI Assistant', href: '/admin/ai/course-assistant-settings', icon: BookOpen, description: 'Lesson tutoring, connection and member access.' },
    { group: 'assistants', title: 'Newsletter', href: '/admin/newsletter/ai-setup', icon: Newspaper, description: 'News scan, article writing, hero image and connection status.' },
    { group: 'assistants', title: 'Daily Challenge AI', href: '/admin/ai/daily-challenge/workspace?section=setup&tab=ai', icon: CalendarDays, description: 'Generate scenarios, review answers and manage scheduling and fallback.' },
    { group: 'assistants', title: 'PMP Exam Simulator AI', href: '/admin/ai/pmp-settings', icon: ClipboardCheck, description: 'Question explanations and follow-up tutoring.' },
    { group: 'assistants', title: 'AI Resume Assistant', href: '/admin/ai/workspace/resume-assistant', icon: FileText, description: 'Resume extraction, analysis and writing suggestions.' },
    { group: 'assistants', title: 'AI Interview Preparation', href: '/admin/ai/workspace/interview-assistant', icon: Mic, description: 'AI answer review and feedback instructions.' },
    { group: 'assistants', title: 'Website translation', href: '/admin/ai/translation', icon: Languages, description: 'Bangla translation: provider, model, key, connection test and on/off switch.' },
    { group: 'limits', title: 'AI usage management', href: '/admin/ai/usage-management', icon: BarChart3, description: 'Membership allowances, member credits and usage rules.' },
    { group: 'limits', title: 'AI refill packages', href: '/admin/ai/refill-packages', icon: Wallet, description: 'Credit refill packages and pricing.' },
];


const workspace = (key: string, title: string, description: string) => {
    const item = aiWorkspaceLinks.find(link => link.key === key)!;
    return { ...item, title, description };
};

export const aiManagementGroups = [
    { key: 'overview', title: 'Overview', icon: LayoutDashboard, description: 'Start here and review AI activity.', links: [] },
    { key: 'connections', title: 'Connect AI', icon: KeyRound, description: 'Add and test your API keys. Use existing providers and approved models.', links: [
        workspace('keys', 'API keys', 'Add a key, test it and activate it for the appropriate service.'),
        workspace('providers', 'Providers', 'Manage the AI services available to your platform.'),
        workspace('models', 'Models & prices', 'Review approved models and configure provider prices when needed.'),
    ] },
    { key: 'assistants', title: 'AI features', icon: GitFork, description: 'Choose the feature you want to configure.', links: aiSettingsLinks.filter(link => link.group === 'assistants') },
    { key: 'limits', title: 'Usage & limits', icon: Wallet, description: 'Control spending, membership allowances and credit packages.', links: [
        workspace('budget', 'Spending limits', 'Set daily and monthly budgets for AI requests.'),
        ...aiSettingsLinks.filter(link => link.group === 'limits'),
        workspace('usage', 'Usage & analytics', 'Review actual costs, requests and token usage.'),
    ] },
    { key: 'advanced', title: 'Advanced', icon: Settings2, description: 'Manage operation-level routing and troubleshoot AI services.', links: [
        { key: 'credit-pricing', title: 'Credit pricing & safety', href: '/admin/ai/usage-management?tab=pricing', icon: Wallet, description: 'Manage existing operation charges and technical safety settings.' },
        workspace('features', 'Advanced feature routing', 'Configure primary and backup routes, model assignments and assistant instructions.'),
        workspace('health', 'Connection health', 'Run connection checks and review recent failures.'),
        workspace('audit', 'Audit logs', 'Review configuration changes and diagnostic history.'),
    ] },
].map(group => ({ ...group, href: `${base}/${group.key}` }));

export function aiManagementGroupFor(active: string, dailyAi = false) {
    const href = dailyAi ? '/admin/ai/daily-challenge/workspace?section=setup&tab=ai' : active;
    return aiManagementGroups.find(group => group.href === href || group.links.some(link => link.href === href));
}
