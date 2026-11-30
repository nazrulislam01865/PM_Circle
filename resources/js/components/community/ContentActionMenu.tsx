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
    toast.success('Report submitted', { description: "We'll review this report and notify you when a decision is made.", position: 'top-right', duration: 10000, action: { label: 'Done', onClick: () => {} }, closeButton: true });
}

/** Owner deletion and comment reporting share the same menu and confirmation styling. */
export function ContentActionMenu({ endpoint, kind, isOwner, onDeleted }: {
    endpoint: string; kind: 'post' | 'comment'; isOwner: boolean; onDeleted?: (count?: number) => void;
}) {
    const id = useId();
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [reason, setReason] = useState('spam');
    const [details, setDetails] = useState('');
    const [error, setError] = useState('');
    const submit = async () => {
        if (busy) return;
        setBusy(true); setError('');
        try {
            const response = await fetch(isOwner ? endpoint : `${endpoint}/report`, {
                method: isOwner ? 'DELETE' : 'POST', credentials: 'same-origin',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' },
                ...(!isOwner ? { body: JSON.stringify({ reason, details }) } : {}),
            });
            const result = await response.json().catch(() => null);
            if (!response.ok) throw new Error(response.status === 419 ? 'Session expired. Refresh and try again.' : response.status === 429 ? 'Too many attempts. Please try again later.' : result?.message ?? 'Unable to complete this action. Please retry.');
            setOpen(false); setDetails('');
            if (isOwner) onDeleted?.(result?.post_comments_count);
            else reportSubmitted();
        } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to complete this action.'); }
        finally { setBusy(false); }
    };
    return <div className="pm-post-actions-root" data-feed-pin={open || busy || undefined}>
        <DropdownMenu><DropdownMenuTrigger asChild><button type="button" className="pm-post-menu-trigger" aria-label={`More options for ${kind}`}><Ellipsis size={20}/></button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="pm-post-menu-content"><DropdownMenuItem className={`pm-post-menu-item${isOwner ? ' is-danger' : ''}`} onSelect={() => { setError(''); setOpen(true); }}>{isOwner ? <Trash2 size={17}/> : <Flag size={17}/>} {isOwner ? 'Delete' : 'Report'} {kind}</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
        <Dialog open={open} onOpenChange={next => { if (!busy) setOpen(next); }}><DialogContent className={isOwner ? 'pm-post-delete-dialog' : 'pm-post-report-dialog'} aria-describedby={`${id}-description`}>
            <DialogTitle className="pm-post-report-title">{isOwner ? `Delete ${kind}?` : `Report ${kind}`}</DialogTitle>
            <form onSubmit={event => { event.preventDefault(); void submit(); }}>
                <div className="pm-post-report-content"><p id={`${id}-description`}>{isOwner ? `This ${kind} will be removed from the community. This action cannot be undone from your account.` : `Why are you reporting this ${kind}?`}</p>
                    {!isOwner && <><div className="pm-post-report-reasons" role="radiogroup" aria-label="Report reason">{reportReasons.map(([value,label]) => <label className="pm-post-report-choice" key={value}><input type="radio" name={`${id}-reason`} checked={reason === value} onChange={() => setReason(value)}/>{label}</label>)}</div><label htmlFor={`${id}-details`} className="pm-post-report-detail-label">Additional details (optional)</label><textarea id={`${id}-details`} className="pm-post-report-detail" maxLength={1000} value={details} onChange={event => setDetails(event.target.value)}/></>}
                    {error && <p role="alert" className="pm-post-action-error">{error}</p>}
                </div><div className="pm-post-report-footer"><button type="button" className="pm-button pm-button-outline" disabled={busy} onClick={() => setOpen(false)}>Cancel</button><button type="submit" className={`pm-button${isOwner ? ' pm-content-delete-button' : ''}`} disabled={busy}>{busy ? 'Please wait…' : isOwner ? `Delete ${kind}` : 'Submit report'}</button></div>
            </form>
        </DialogContent></Dialog>
    </div>;
}
