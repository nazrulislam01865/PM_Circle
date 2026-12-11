import { canonicalPath, applicationUrl } from '@/lib/application-url';
import { useCallback } from 'react';
import { usePage } from '@inertiajs/react';

export type PageVisibilityRule = { key: string; title: string; paths: string[]; reason: string };

export function matchesPageRule(pattern: string, url: URL): boolean {
    const [base, condition] = pattern.split('?');
    let path: string;
    try { path = canonicalPath(decodeURIComponent(url.pathname)).replace(/\/+$/, '') || '/'; } catch { return false; }
    const descendants = base.endsWith('/*');
    const prefix = descendants ? base.slice(0, -2) : base;
    if (prefix.includes('{')) {
        const template: Record<string, string> = {
            '{id}': '[0-9]+', '{segment}': '[^/]+',
            '{event}': '(?!(?:create)(?:/|$))[^/]+',
            '{path}': '(?!(?:courses|my-learning|certificates|skills-check|starting-point-result|editor-media)(?:/|$))[^/]+',
        };
        const expression = prefix.split('/').map(part => template[part] ?? part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('/');
        if (!new RegExp(`^${expression}${descendants ? '(?:/.*)?' : ''}$`).test(path)) return false;
    } else if (path !== prefix && !(descendants && path.startsWith(`${prefix}/`))) return false;
    if (!condition) return true;
    const [key, value] = condition.split('=');
    return url.searchParams.getAll(key).at(-1) === value;
}

export function blockedPage(rules: PageVisibilityRule[], href: string | URL, origin: string): PageVisibilityRule | undefined {
    if (!rules.length || !href || (typeof href === 'string' && href.startsWith('#'))) return;
    try {
        const url = new URL(href, origin);
        if (url.origin !== origin || !['http:', 'https:'].includes(url.protocol)) return;
        return rules.find(rule => rule.paths.some(pattern => matchesPageRule(pattern, url)));
    } catch { return undefined; }
}

const emptyRules: PageVisibilityRule[] = [];

export function usePageVisibility() {
    const rules = usePage<{ pageVisibility?: PageVisibilityRule[] }>().props.pageVisibility ?? emptyRules;
    const available = useCallback((href: string) => !blockedPage(rules, href, typeof window === 'undefined' ? 'https://pmwaypoint.local' : window.location.origin), [rules]);
    return { rules, available };
}

/** Fallback for existing root-relative links outside the explicitly filtered lists.
 * Only fixed server-catalog paths enter these CSS selectors, never admin message text.
 * Contextual prose links are retained so the shared dialog can explain unavailability.
 */
export function discoveryLinkStyles(rules: PageVisibilityRule[], origin: string): string {
    const selectors = new Set<string>();
    for (const rule of rules) for (const pattern of rule.paths) {
        if (!/^\/[a-z0-9/\-]*(?:\*|\?[a-z]+=[a-z\-]+)?$/.test(pattern)) continue;
        const [base, condition] = pattern.split('?');
        const prefix = base.endsWith('/*');
        const path = prefix ? base.slice(0, -2) : base;
        for (const href of new Set([path, `${origin}${path}`, applicationUrl(path), `${origin}${applicationUrl(path)}`])) {
            const esc = JSON.stringify;
            if (condition) {
                for (const slash of ['', '/']) {
                    const start = `${href}${slash}?`;
                    selectors.add(`[href=${esc(`${start}${condition}`)}]`);
                    for (const tail of ['&', '#']) selectors.add(`[href^=${esc(`${start}${condition}${tail}`)}]`);
                    selectors.add(`[href^=${esc(start)}][href$=${esc(`&${condition}`)}]`);
                    for (const tail of ['&', '#']) selectors.add(`[href^=${esc(start)}][href*=${esc(`&${condition}${tail}`)}]`);
                }
            } else {
                selectors.add(`[href=${esc(href)}]`);
                selectors.add(`[href^=${esc(`${href}?`)}]`);
                selectors.add(`[href^=${esc(`${href}#`)}]`);
                if (path !== '/') {
                    selectors.add(`[href=${esc(`${href}/`)}]`);
                    selectors.add(`[href^=${esc(`${href}/?`)}]`);
                    selectors.add(`[href^=${esc(`${href}/#`)}]`);
                    if (prefix) selectors.add(`[href^=${esc(`${href}/`)}]`);
                }
            }
        }
    }
    return selectors.size ? `a:is(${[...selectors].join(',')}):not(p a, .pm-rich-text a, [data-page-reference], [data-page-reference] a, .pm-brand) { display: none !important; }` : '';
}
