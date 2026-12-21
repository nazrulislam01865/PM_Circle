import { applicationUrl } from '@/lib/application-url';

export async function lessonRequest<T>(url: string, body: Record<string, unknown>): Promise<T> {
    const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
    const response = await fetch(applicationUrl(url), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-TOKEN': csrf, 'X-Requested-With': 'XMLHttpRequest' }, body: JSON.stringify(body) });
    const data = await response.json().catch(() => null);
    if (response.ok && data) return data as T;
    const retry = Number(response.headers.get('Retry-After'));
    if (response.status === 429) throw new Error(`Too many requests. ${retry > 0 ? `Try again in ${retry} seconds.` : 'Please try again shortly.'}`);
    if (response.status === 401 || response.status === 419) throw new Error('Your session expired. Refresh the page and sign in again if needed.');
    if (response.status === 403) throw new Error('Your enrollment or membership does not currently allow this action.');
    if (response.status === 409) throw new Error('This lesson has changed. Reload the page before continuing.');
    if (response.status === 422) throw new Error(data?.errors ? Object.values(data.errors).flat().join(' ') : 'Check your input and try again.');
    throw new Error('The request could not be completed. Please try again.');
}
