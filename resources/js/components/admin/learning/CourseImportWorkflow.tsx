import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { Check } from 'lucide-react';

export const importRoot = '/admin/learning/courses/import';
export type ImportStats = { modules: number; lessons: number; readingSections: number; practiceScenarios: number; takeaways: number; cueCards: number; glossary: number; lessonQa: number; questions: number; references: number };
export type ImportDraft = { id: number; title: string };
export type ImportErrors = Record<string, string>;

export function ImportSteps({ step }: { step: number }) {
    const { can } = useAdminAccess();
    const labels = can('courses.publish') ? ['Upload workbook', 'Validate', 'Review & edit', 'Finalize'] : ['Upload workbook', 'Validate', 'Review & save draft'];
    return <ol className="pm-import-steps" aria-label="Bulk upload progress">{labels.map((label, index) => <li key={label} aria-current={step === index + 1 ? 'step' : undefined} className={step === index + 1 ? 'is-active' : step > index + 1 ? 'is-complete' : ''}><span className="pm-import-step-number">{step > index + 1 ? <Check size={16} aria-label="Completed"/> : index + 1}</span><span>{label}</span></li>)}</ol>;
}

export function ImportMetrics({ stats }: { stats: ImportStats }) {
    return <div className="pm-import-metrics">{([['modules','Modules'],['lessons','Lessons'],['readingSections','Reading sections'],['practiceScenarios','Practice scenarios'],['takeaways','Takeaways'],['cueCards','Cue cards'],['glossary','Glossary terms'],['lessonQa','Lesson Q&A'],['questions','Knowledge checks'],['references','References']] as const).map(([key,label]) => <div className="pm-import-metric" key={key}><strong>{stats[key]}</strong><span>{label}</span></div>)}</div>;
}

export function ImportErrorNotice({ errors }: { errors: ImportErrors }) {
    return Object.keys(errors).length ? <div className="pm-admin-notice pm-admin-notice-error" role="alert"><div><strong>Could not complete this step.</strong><ul>{Object.entries(errors).map(([key, message]) => <li key={key}>{message}</li>)}</ul></div></div> : null;
}

export async function importRequest<T>(url: string, body: FormData | Record<string, unknown>): Promise<T> {
    const multipart = body instanceof FormData;
    try {
        const response = await fetch(applicationUrl(url), { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '', 'X-Requested-With': 'XMLHttpRequest', ...(!multipart ? { 'Content-Type': 'application/json' } : {}) }, body: multipart ? body : JSON.stringify(body) });
        const data = await response.json().catch(() => null);
        if (response.ok && data) return data as T;
        if (response.status === 422 && data?.errors) throw Object.fromEntries(Object.entries(data.errors).map(([key, value]) => [key, Array.isArray(value) ? String(value[0]) : String(value)]));
        if (response.status === 429) { const seconds = Number(response.headers.get('Retry-After')); throw { request: seconds > 0 ? `Too many requests. Try again in ${seconds} seconds.` : 'Too many requests. Please try again shortly.' }; }
        if ([401, 403, 419].includes(response.status)) throw { request: 'Your session or permissions have changed. Refresh and sign in again.' };
        if (response.status === 413) throw { file: 'The upload exceeds the server file size limit.' };
        throw { request: 'The request could not be completed. Please try again.' };
    } catch (error) {
        if (error instanceof Error) throw { request: 'Connection interrupted. Check your connection and try again.' };
        throw error;
    }
}
