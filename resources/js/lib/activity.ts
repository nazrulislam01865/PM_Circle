/**
 * Watches every request that uploads or changes something, so each page shows a loader without its own code.
 * The pressed button gets a spinner and a small status appears at the top of the screen.
 */
export type Activity = { kind: 'upload' | 'save' | 'delete' | 'work'; percent: number | null } | null;
type Task = { kind: NonNullable<Activity>['kind']; percent: number | null; since: number; shown: boolean };

const WRITES = /^(POST|PUT|PATCH|DELETE)$/;
/** Small taps and conversations that already answer on the spot. */
const QUIET = /\/(?:reactions?|likes?|follow|votes?|notifications|heartbeat|presence|typing|progress|chat|messages|language|views?)(?:[/?-]|$)/i;
/** Requests that do work the reader would not call saving. */
const WORKS = /(?:test|preview|export|generate|check|verify|review|search|extract|diagnos|analy[sz]e|start|log-?in|log-?out|otp|forgot-password|checkout|refresh)(?:[/?-]|$)/i;
/** A change that follows a press within this time belongs to that press. Later ones are background saves. */
const PRESS_WINDOW = 1000;
const SHOW_AFTER = 200;
const SHOW_AT_LEAST = 500;

export function hasFile(body: unknown): boolean {
    if (typeof Blob !== 'undefined' && body instanceof Blob) return body.size > 0;
    if (typeof FormData === 'undefined' || !(body instanceof FormData)) return false;
    for (const [, value] of body.entries()) if (typeof value !== 'string' && value.size > 0) return true;
    return false;
}

/** What to show for a request, or null when it should stay quiet. */
export function classifyRequest(method: string, url: string, body: unknown, origin: string, pressed: boolean): NonNullable<Activity>['kind'] | null {
    if (!WRITES.test(method.toUpperCase())) return null;
    let target: URL;
    try { target = new URL(url, origin); } catch { return null; }
    if (target.origin !== new URL(origin).origin) return null;
    if (hasFile(body)) return 'upload';
    if (!pressed || QUIET.test(target.pathname)) return null;
    if (method.toUpperCase() === 'DELETE') return 'delete';
    return method.toUpperCase() === 'POST' && WORKS.test(target.pathname) ? 'work' : 'save';
}

const tasks = new Set<Task>();
const listeners = new Set<() => void>();
let current: Activity = null;
function publish() {
    const visible = [...tasks].filter(task => task.shown);
    // An upload takes longest and has a percentage, so it is the one to show.
    const task = visible.find(item => item.kind === 'upload') ?? visible[visible.length - 1];
    const next = task ? { kind: task.kind, percent: task.percent } : null;
    if (next?.kind === current?.kind && next?.percent === current?.percent) return;
    current = next;
    listeners.forEach(listener => listener());
}
export const subscribeActivity = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const currentActivity = () => current;

let press: { at: number; button: HTMLElement | null } = { at: -Infinity, button: null };
const spinning = new Map<HTMLElement, number>();
const ownLoader = '[class*="spin"], [class*="loader"], .pm-save-face, progress';
function spin(button: HTMLElement) {
    const count = spinning.get(button) ?? 0;
    if (!count && (button.matches('.pm-save-button') || button.querySelector(ownLoader))) return () => {};
    spinning.set(button, count + 1);
    button.dataset.pmLoading = button.textContent?.trim() ? 'text' : 'icon';
    return () => {
        const left = (spinning.get(button) ?? 1) - 1;
        if (left > 0) { spinning.set(button, left); return; }
        spinning.delete(button);
        delete button.dataset.pmLoading;
    };
}

function begin(method: string, url: string, body: unknown) {
    const pressed = performance.now() - press.at < PRESS_WINDOW;
    const kind = classifyRequest(method, url, body, window.location.origin, pressed);
    if (!kind) return null;
    const task: Task = { kind, percent: null, since: 0, shown: false };
    const button = pressed ? press.button : null;
    let release = () => {};
    tasks.add(task);
    const timer = window.setTimeout(() => {
        task.shown = true; task.since = performance.now();
        if (button?.isConnected) release = spin(button);
        publish();
    }, kind === 'upload' ? 0 : SHOW_AFTER);
    let ended = false;
    return {
        progress(percent: number) { task.percent = percent; publish(); },
        end() {
            if (ended) return;
            ended = true;
            window.clearTimeout(timer);
            // Shown briefly at least, so it never flashes.
            window.setTimeout(() => { release(); tasks.delete(task); publish(); }, task.shown ? Math.max(0, SHOW_AT_LEAST - (performance.now() - task.since)) : 0);
        },
    };
}

let watching = false;
export function watchActivity() {
    if (watching || typeof window === 'undefined') return;
    watching = true;
    const remember = (button: Element | null) => { press = { at: performance.now(), button: button instanceof HTMLElement ? button : null }; };
    document.addEventListener('click', event => remember((event.target as Element | null)?.closest?.('button, [role="button"], a.btn, a.pm-button') ?? null), true);
    document.addEventListener('submit', event => remember(event.submitter ?? (event.target as HTMLFormElement).querySelector('[type="submit"]')), true);
    for (const type of ['change', 'drop']) document.addEventListener(type, () => remember(null), true);
    document.addEventListener('keydown', event => { if (event.key === 'Enter' || event.ctrlKey || event.metaKey) remember(null); }, true);

    const nativeFetch = window.fetch;
    window.fetch = function (input, init) {
        const request = typeof Request !== 'undefined' && input instanceof Request ? input : null;
        const task = begin(init?.method ?? request?.method ?? 'GET', request?.url ?? String(input), init?.body);
        const result = nativeFetch.call(window, input, init);
        if (task) result.then(task.end, task.end);
        return result;
    };
    const { open, send } = XMLHttpRequest.prototype;
    const targets = new WeakMap<XMLHttpRequest, [string, string]>();
    XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
        targets.set(this, [method, String(url)]);
        return (open as (...args: unknown[]) => void).call(this, method, url, ...rest);
    } as typeof open;
    XMLHttpRequest.prototype.send = function (body) {
        const [method, url] = targets.get(this) ?? ['GET', ''];
        const task = begin(method, url, body);
        if (task) {
            if (hasFile(body)) this.upload.addEventListener('progress', event => { if (event.lengthComputable && event.total) task.progress(Math.round(event.loaded / event.total * 100)); });
            this.addEventListener('loadend', task.end);
        }
        try { send.call(this, body); } catch (error) { task?.end(); throw error; }
    };
}
