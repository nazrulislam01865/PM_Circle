import { Link } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { AdminTabLabel } from '@/components/admin/AdminTabLabel';
import { applicationUrl } from '@/lib/application-url';
import { Table } from './WorkspaceShared';

export type Page<T> = { data: T[]; current_page: number; last_page: number; total: number; from: number | null; to: number | null; prev_page_url: string | null; next_page_url: string | null; links: { url: string | null; label: string; active: boolean }[] };

type Tab = { key: string; label: string; icon?: string; href?: string };
export function WorkspaceTabs({ tabs, active, onChange, label }: { tabs: Tab[]; active: string; onChange?: (key: string) => void; label: string }) {
    return <nav className="pm-ai-admin-tabs pm-ai-workspace-tabs" aria-label={label}>
        {tabs.map(tab => {
            const content = <AdminTabLabel icon={tab.icon ?? tab.key}>{tab.label}</AdminTabLabel>;
            const props = { className: active === tab.key ? 'is-active' : '', 'aria-current': active === tab.key ? 'page' as const : undefined };
            return tab.href ? <Link key={tab.key} href={applicationUrl(tab.href)} {...props}>{content}</Link> : <button key={tab.key} type="button" onClick={() => onChange?.(tab.key)} {...props}>{content}</button>;
        })}
    </nav>;
}

export function WorkspacePagination<T>({ page, preserveState = false }: { page: Page<T>; preserveState?: boolean }) {
    return <nav className="pm-ai-workspace-pagination" aria-label="Pagination">
        <span className="pm-admin-hint">{page.total ? `Showing ${page.from ?? 0}–${page.to ?? 0} of ${page.total.toLocaleString()}` : 'No records'}</span>
        {(page.last_page > 1 || page.current_page > 1) && <div className="pm-ai-workspace-pagination-actions">
            {page.prev_page_url ? <Link href={applicationUrl(page.prev_page_url)} preserveState={preserveState} className="pm-admin-button" aria-label="Previous page"><ChevronLeft size={16}/> Previous</Link> : <button type="button" className="pm-admin-button" disabled><ChevronLeft size={16}/> Previous</button>}
            {page.links.filter(link => /^\d+$|^\.\.\.$/.test(link.label)).map((link, index) => link.url && !link.active ? <Link key={`${link.label}-${index}`} href={applicationUrl(link.url)} preserveState={preserveState} className="pm-admin-button pm-ai-page-number" aria-label={`Page ${link.label}`}>{link.label}</Link> : <span key={`${link.label}-${index}`} className={`pm-ai-page-number${link.active ? ' is-current' : ''}`} aria-current={link.active ? 'page' : undefined}>{link.label}</span>)}
            <span className="pm-ai-page-compact">{page.current_page} / {page.last_page}</span>
            {page.next_page_url ? <Link href={applicationUrl(page.next_page_url)} preserveState={preserveState} className="pm-admin-button" aria-label="Next page">Next <ChevronRight size={16}/></Link> : <button type="button" className="pm-admin-button" disabled>Next <ChevronRight size={16}/></button>}
        </div>}
    </nav>;
}

/** Only for already-loaded, bounded registry/aggregate rows; historical logs use server pagination. */
export function RegistryTable({ columns, rows, className = '', pageSize = 10 }: { columns: string[]; rows: ReactNode[][]; className?: string; pageSize?: number }) {
    const [requestedPage, setPage] = useState(1);
    const last = Math.max(1, Math.ceil(rows.length / pageSize));
    const page = Math.min(requestedPage, last);
    const start = (page - 1) * pageSize;
    return <><Table columns={columns} rows={rows.slice(start, start + pageSize)} className={className}/>{rows.length > pageSize && <nav className="pm-ai-workspace-pagination" aria-label="Registry pagination"><span className="pm-admin-hint">Showing {start + 1}–{Math.min(start + pageSize, rows.length)} of {rows.length}</span><div className="pm-ai-workspace-pagination-actions"><button type="button" className="pm-admin-button" disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft size={16}/> Previous</button><span>{page} / {last}</span><button type="button" className="pm-admin-button" disabled={page === last} onClick={() => setPage(page + 1)}>Next <ChevronRight size={16}/></button></div></nav>}</>;
}
