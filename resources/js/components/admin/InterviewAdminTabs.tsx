import { Link } from '@inertiajs/react';
import { applicationUrl } from '@/lib/application-url';
import { AdminTabLabel } from '@/components/admin/AdminTabLabel';

export type InterviewCatalogTab = 'options' | 'sets' | 'questions' | 'settings';
const base = '/admin/interview-preparation';
const tabs = [['options', 'Member options'], ['sets', 'Question sets'], ['questions', 'Question bank'], ['settings', 'Practice settings']] as const;

/** The AI tab uses the same centrally authorized settings page, within interview navigation. */
export function InterviewAdminTabs({ active, onSelect }: { active: InterviewCatalogTab | 'ai'; onSelect?: (tab: InterviewCatalogTab) => void }) {
    return <nav className="pm-interview-admin-tabs" aria-label="Interview administration">
        {tabs.map(([key, label]) => onSelect
            ? <button key={key} type="button" aria-current={active === key ? 'page' : undefined} onClick={() => onSelect(key)}><AdminTabLabel icon={key}>{label}</AdminTabLabel></button>
            : <Link key={key} aria-current={active === key ? 'page' : undefined} href={applicationUrl(`${base}?tab=${key}`)}><AdminTabLabel icon={key}>{label}</AdminTabLabel></Link>)}
        <Link href={applicationUrl(`${base}/ai`)} aria-current={active === 'ai' ? 'page' : undefined}><AdminTabLabel icon="ai">AI settings</AdminTabLabel></Link>
    </nav>;
}
