import { Link } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** The first, last and neighbouring page numbers, with null where pages are skipped. */
function pageNumbers(current: number, last: number): (number | null)[] {
    const shown = [...new Set([1, current - 1, current, current + 1, last])].filter(page => page >= 1 && page <= last).sort((a, b) => a - b);
    return shown.flatMap((page, index) => index && page - shown[index - 1] > 1 ? [null, page] : [page]);
}

/** Numbered pages on wide screens; Previous, "Page x of y" and Next on phones. */
export function FeedPagination({ current, last, href }: { current: number; last: number; href: (page: number) => string }) {
    if (last < 2) return null;
    const toList = () => document.querySelector('.gc-stream')?.scrollIntoView();
    const step = (page: number, label: string, previous: boolean) => {
        const content = <>{previous && <ChevronLeft size={18} aria-hidden="true"/>}<span>{label}</span>{!previous && <ChevronRight size={18} aria-hidden="true"/>}</>;
        return page >= 1 && page <= last
            ? <Link className="gc-pager-link gc-pager-step" href={href(page)} preserveState onSuccess={toList}>{content}</Link>
            : <span className="gc-pager-link gc-pager-step" aria-disabled="true">{content}</span>;
    };
    return <nav className="gc-pagination" aria-label="Post pages">
        {step(current - 1, 'Previous', true)}
        <span className="gc-page-numbers">{pageNumbers(current, last).map((page, index) => page === null
            ? <span key={`gap-${index}`} className="gc-page-gap">…</span>
            : <Link key={page} className="gc-pager-link" href={href(page)} preserveState onSuccess={toList} aria-label={`Page ${page}`} aria-current={page === current ? 'page' : undefined}>{page}</Link>)}</span>
        <span className="gc-page-status">Page {current} of {last}</span>
        {step(current + 1, 'Next', false)}
    </nav>;
}
