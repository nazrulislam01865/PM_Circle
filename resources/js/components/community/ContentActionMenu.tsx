import { applicationUrl } from '@/lib/application-url';
import { DeleteContentDialog } from '@/components/pm/DeleteContentDialog';
import { useId, useState } from 'react';
import { Ellipsis, Flag, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

export const reportReasons = [
    ['spam', 'Spam or scam'], ['harassment', 'Harassment or bullying'], ['hate', 'Hate speech'],
    ['privacy', 'Sharing private information'], ['other', 'Other'],
] as const;

export function reportSubmitted() {
    toast.success('Report submitted', { description: "The content is hidden from your view while our moderation team reviews it. We will notify you of the decision.", position: 'top-right', duration: 10000, action: { label: 'Done', onClick: () => {} }, closeButton: true });
}

/** Owner deletion and comment reporting share the same menu and confirmation styling. */
export function ContentActionMenu({ endpoint, kind, isOwner, onDeleted }: {
    endpoint: string; kind: 'post' | 'comment' | 'answer'; isOwner: boolean; onDeleted?: (count?: number, retained?: boolean, replies?: number) => void;
}) {
    const id = useId();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [reason, setReason] = useState<string>('');
    const [details, setDetails] = useState('');
    const [error, setError] = useState('');
    const submit = async () => {
        if (busy || !reason || (reason === 'other' && !details.trim())) return;
        setBusy(true); setError('');
        try {
            const response = await fetch(applicationUrl(`${endpoint}/report`), {
                method: 'POST', credentials: 'same-origin',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' },
                body: JSON.stringify({ reason, details }),
            });
            const result = await response.json().catch(() => null);
            if (!response.ok) throw new Error(response.status === 419 ? 'Session expired. Refresh and try again.' : response.status === 429 ? 'Too many attempts. Please try again later.' : result?.message ?? 'Unable to complete this action. Please retry.');
            setOpen(false); setDetails('');
            reportSubmitted();
            if (kind === 'comment') onDeleted?.(result.post_comments_count, false, result.root_replies_count);
        } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to complete this action.'); }
        finally { setBusy(false); }
    };
    return <div className="pm-post-actions-root" data-feed-pin={open || busy || undefined}>
        <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="pm-post-menu-trigger" aria-label={`More options for ${kind}`}><Ellipsis size={20}/></button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="pm-post-menu-content"><DropdownMenuItem className={`pm-post-menu-item${isOwner ? ' is-danger' : ''}`} onSelect={() => { setError(''); setReason(''); setDetails(''); setOpen(true); }}>{isOwner ? <Trash2 size={17}/> : <Flag size={17}/>} {isOwner ? 'Delete' : 'Report'} {kind}</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
        {isOwner ? <DeleteContentDialog open={open} kind={kind} endpoint={endpoint} onClose={() => setOpen(false)} onDeleted={result => onDeleted?.(result.post_comments_count, result.thread_retained, result.root_replies_count)}/> : <Dialog open={open} onOpenChange={next => { if (!busy) setOpen(next); }}><DialogContent className="pm-post-report-dialog" aria-describedby={`${id}-description`}>
            <DialogTitle className="pm-post-report-title">{`Report ${kind}`}</DialogTitle>
            <form onSubmit={event => { event.preventDefault(); void submit(); }}>
                <div className="pm-post-report-content"><p id={`${id}-description`}>{`Why are you reporting this ${kind}?`}</p>
                    <><div className="pm-post-report-reasons" role="radiogroup" aria-label="Report reason">{reportReasons.map(([value,label]) => <label className="pm-post-report-choice" key={value}><input type="radio" name={`${id}-reason`} checked={reason === value} onChange={() => setReason(value)} required/>{label}</label>)}</div><label htmlFor={`${id}-details`} className="pm-post-report-detail-label">{reason === 'other' ? 'Details (required)' : 'Additional details (optional)'}</label><textarea id={`${id}-details`} className="pm-post-report-detail" maxLength={1000} required={reason === 'other'} value={details} onChange={event => setDetails(event.target.value)}/></>
                    {error && <p role="alert" className="pm-post-action-error">{error}</p>}
                </div><div className="pm-post-report-footer"><button type="button" className="pm-button pm-button-outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</button><button type="submit" className="pm-button" disabled={busy || !reason || (reason === 'other' && !details.trim())}>{busy ? 'Please wait…' : 'Submit report'}</button></div>
            </form>
        </DialogContent></Dialog>}
    </div>;
}
