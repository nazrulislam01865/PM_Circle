/** The Laravel route mount is presentation/transport only. Keep stored logical URLs stable. */
const roots = new Set([
    'about', 'activity-log', 'admin', 'ai', 'ai-resume-assistant', 'api', 'auth', 'billing',
    'community', 'contact', 'daily-challenge', 'dashboard', 'discover-pm', 'email',
    'events', 'exam-simulator', 'exams', 'explore-ai', 'forgot-password', 'help-center',
    'how-to-purchase', 'interview-preparation', 'join', 'language', 'learning', 'login', 'logout',
    'members', 'membership', 'newsletter', 'newsroom', 'notifications', 'passkeys', 'pm-trends', 'insights', 'post-media',
    'posts', 'pricing', 'privacy', 'profile-media', 'refund-policy', 'register',
    'reset-password', 'saved-courses', 'saved-posts', 'scenarios', 'settings', 'simulators',
    'terms', 'two-factor-challenge', 'user',
]);

let browserPrefix: string | undefined;

export function applicationPrefix(): string {
    // Use the server-rendered value in browsers. The Vite SSR build uses the same deployment flag.
    if (typeof document !== 'undefined') {
        return browserPrefix ??= document.querySelector<HTMLMetaElement>('meta[name="pm-application-prefix"]')?.content === '/home' ? '/home' : '';
    }
    return import.meta.env?.VITE_PM_APPLICATION_PREFIX === '/home' ? '/home' : '';
}

export function canonicalPath(path: string): string {
    if (/^\/home(?:[/?#]|$)/.test(path)) {
        const rest = path.slice(5);
        path = rest.startsWith('/') ? rest : `/${rest}`;
    }
    // Match the stable logical keys used by navigation, permissions and loading layouts.
    return path
        .replace(/^\/pmwayadmin(?:\/dashboard)?\/?(?=[?#]|$)/, '/admin')
        .replace(/^\/pmwayadmin\/newsroom(?=[/?#]|$)/, '/admin/newsletter')
        .replace(/^\/pmwayadmin(?=[/?#]|$)/, '/admin');
}

function isApplicationPath(path: string): boolean {
    if (!path.startsWith('/') || path.startsWith('//')) return false;
    const first = path.split(/[/?#]/)[1];
    return !first || roots.has(first);
}

/** Prefix known application URLs only. Assets, anchors, external URLs, and machine endpoints are unchanged. */
function mapPath(path: string): string {
    const logical = canonicalPath(path).replace(/^\/pm-trends(?=\/|[?#]|$)/, '/insights');
    if (!isApplicationPath(logical)) return path;
    const external = logical
        .replace(/^\/admin\/?(?=[?#]|$)/, '/pmwayadmin/dashboard')
        .replace(/^\/admin\/newsletter(?=[/?#]|$)/, '/pmwayadmin/newsroom')
        .replace(/^\/admin(?=[/?#]|$)/, '/pmwayadmin');
    const prefix = applicationPrefix();
    if (!prefix) return external;
    if (external === '/') return prefix;
    return `${prefix}${external}`;
}

function mapString(value: string): string {
    if (value.startsWith('/') && !value.startsWith('//')) {
        return /[?&]signature=/.test(value.split('#')[0]) ? value : mapPath(value);
    }
    if (/^https?:\/\//i.test(value)) {
        try {
            const url = new URL(value);
            const origin = typeof window !== 'undefined' ? window.location.origin : import.meta.env?.VITE_PM_APPLICATION_ORIGIN;
            if (url.origin !== origin || url.username || url.password) return value;
            const path = `${url.pathname}${url.search}${url.hash}`;
            // A signature covers the original URL; never silently rewrite it.
            if (url.searchParams.has('signature')) return value;
            const mapped = mapPath(path);
            return mapped === path ? value : `${url.origin}${mapped}`;
        } catch { return value; }
    }
    return value;
}

/** Preserve the input type (including Wayfinder URL/method and form definitions). */
export function applicationUrl<T>(value: T): T {
    if (typeof value === 'string') return mapString(value) as T;
    if (typeof URL !== 'undefined' && value instanceof URL) {
        const mapped = mapString(value.href);
        return (mapped === value.href ? value : new URL(mapped)) as T;
    }
    if (value && typeof value === 'object') {
        const item = value as { url?: unknown; action?: unknown; method?: unknown };
        if (typeof item.method === 'string' && typeof item.url === 'string') {
            const mapped = mapString(item.url);
            return mapped === item.url ? value : { ...value, url: mapped } as T;
        }
        if (typeof item.method === 'string' && typeof item.action === 'string') {
            const mapped = mapString(item.action);
            return mapped === item.action ? value : { ...value, action: mapped } as T;
        }
    }
    return value;
}
