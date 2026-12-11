import { canonicalPath } from '@/lib/application-url';
import definition from './layouts.json';

// Trusted, static presentation data shared with the initial Blade shell.
type Shape = string | [string, Shape[]];
type Definitions = {
    pages: Record<string, string>;
    routes: [string, string][];
    layouts: Record<string, Shape>;
    fragments: Record<string, Shape>;
    filters: Record<string, [string, string]>;
};
export const skeletons = definition as unknown as Definitions;
const routes = skeletons.routes.map(([pattern, layout]) => [new RegExp(pattern), layout] as const);
export const normalizedPath = (url: URL) => canonicalPath(url.pathname).replace(/\/+$/, '') || '/';

export function destinationLayout(url: URL): string | undefined {
    const path = normalizedPath(url);
    if (path === '/settings/profile' && url.searchParams.get('tab') === 'edit') return 'profile-editor';
    if (path === '/settings/profile' && url.searchParams.get('tab') === 'assistant') return 'resume';
    return routes.find(([pattern]) => pattern.test(path))?.[1];
}

export function renderShape(shape: Shape): HTMLElement {
    if (typeof shape === 'string' && shape.startsWith('@')) {
        return renderShape(skeletons.fragments[shape.slice(1)]);
    }
    const [classes, children] = typeof shape === 'string' ? [shape, []] as const : shape;
    const element = document.createElement('div');
    element.className = classes.split(' ').map(name => `pm-sk-${name}`).join(' ');
    for (const child of children) element.append(renderShape(child));
    return element;
}

export function renderLayout(layout: string, fragment = false): HTMLElement {
    const element = document.createElement('div');
    element.className = 'pm-sk-layout';
    element.dataset.skeleton = layout;
    element.setAttribute('aria-hidden', 'true');
    element.append(renderShape((fragment ? skeletons.fragments : skeletons.layouts)[layout]));
    return element;
}
