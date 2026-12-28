import { useId, useState } from 'react';
import { Pencil, Star, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { RatingStars } from './RatingStars';
import { CompactTextCommentEntry } from '@/components/community/CompactTextCommentEntry';
import { CommentAttachments, commentText, withCommentText } from '@/components/community/CommentAttachments';
import { CommentMentionText } from '@/components/community/CommentMentionText';

export type ReviewComment = { id: string; body: string };
export type ReviewMutation = { rating?: number; body?: string; operation: 'add' | 'edit' | 'remove'; comment_id?: string };
type OwnReview = { rating: number; body: string | null; comments: ReviewComment[] };
const limit = 5;
const words = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

export function ReviewEditor({ title, own, busy, error, save, remove, status, compact = false }: {
    title: string; own?: OwnReview | null; busy: boolean; error?: string;
    save: (data: ReviewMutation) => Promise<boolean>; remove: () => Promise<boolean>; status?: string; compact?:boolean;
}) {
    const id = useId();
    const [rating, setRating] = useState(0);
    const [body, setBody] = useState('');
    const [editing, setEditing] = useState<string | null>(null);
    const [editBody, setEditBody] = useState('');
    const [confirm, setConfirm] = useState<string | null>(null);
    const [message, setMessage] = useState('');
    const comments = own?.comments ?? [];
    const atLimit = comments.length >= limit;
    const iconButton = 'pm-review-icon-action';
    return <div className={`pm-course-review-editor${compact?' is-compact':''}`}>
        {own && <div className="pm-lesson-between pm-review-own-rating"><strong>Your review</strong><div className="pm-review-row-actions"><RatingStars rating={own.rating} size={compact?17:20}/><button type="button" className={iconButton} disabled={busy} title="Delete rating and comments" aria-label="Delete rating and comments" onClick={()=>{setConfirm('rating');setMessage('');}}><Trash2 size={17}/></button></div></div>}
        {comments.map(comment=><article key={comment.id} className="pm-lesson-comment pm-review-comment-row">
            {editing===comment.id ? <form className="pm-lesson-form" onSubmit={async event=>{event.preventDefault();if(busy||!editBody.trim())return;setMessage('');if(await save({operation:'edit',comment_id:comment.id,body:editBody.trim()})){setEditing(null);setEditBody('');setMessage('Comment updated.');}}}>
                <label className="pm-guide-field-label" htmlFor={`${id}-edit`}>Edit comment</label><textarea id={`${id}-edit`} className="pm-guide-control" rows={3} maxLength={2000} value={commentText(editBody)} onChange={event=>setEditBody(withCommentText(editBody,event.target.value))} disabled={busy}/><CommentAttachments body={editBody} onChange={setEditBody} disabled={busy}/><div className="pm-course-workspace-actions pm-review-submit"><button className="pm-guide-button is-outline" type="button" disabled={busy} onClick={()=>setEditing(null)}>Cancel</button><button className="pm-guide-button" type="submit" disabled={busy||!editBody.trim()}>Save</button></div>
            </form> : <div className="pm-review-comment-line"><p className="pm-course-lesson-copy"><CommentMentionText body={comment.body}/></p><div className="pm-review-row-actions"><button type="button" className={iconButton} disabled={busy} title="Edit comment" aria-label="Edit comment" onClick={()=>{setEditing(comment.id);setEditBody(comment.body);setMessage('');}}><Pencil size={17}/></button><button type="button" className={iconButton} disabled={busy} title="Delete comment" aria-label="Delete comment" onClick={()=>{setConfirm(comment.id);setMessage('');}}><Trash2 size={17}/></button></div></div>}
        </article>)}
        <form className="pm-lesson-form" onSubmit={async event => {
            event.preventDefault();
            if(busy || (!own && !rating) || (own && (!body.trim() || atLimit))) return;
            setMessage('');
            if(await save({operation:'add',...(!own?{rating}:{}),body:body.trim()})){setBody('');setRating(0);setMessage(own?'Comment added.':'Review saved.');}
        }}>
            {!own && <fieldset className="pm-lesson-rating"><legend>{title}</legend><div className="pm-lesson-stars">{[1,2,3,4,5].map(value => <label key={value} className={value<=rating?'is-selected':''}><input type="radio" name={`${id}-rating`} checked={rating===value} value={value} disabled={busy} onChange={()=>setRating(value)} aria-label={`${value} ${value===1?'star':'stars'}`}/><Star size={compact?20:30} fill={value<=rating?'currentColor':'none'} aria-hidden="true"/></label>)}</div><span className="pm-review-word" aria-live="polite">{rating ? words[rating-1] : 'Select a rating'}</span></fieldset>}
            <div className="pm-lesson-between">{!own&&<label className="pm-guide-field-label" htmlFor={id}>Short comment (optional)</label>}{own&&<span className="pm-learn-v3-meta">{comments.length} of {limit} comments used</span>}</div>
            {own?<CompactTextCommentEntry id={id} label="Write a comment" placeholder={atLimit?'Comment limit reached. Delete a comment to add another.':'Add a comment...'} body={body} onChange={setBody} maxLength={2000} busy={busy} disabled={atLimit} submitDisabled={!body.trim()||atLimit} submitLabel="Post comment"/>:<>
                <textarea id={id} className="pm-guide-control" maxLength={2000} rows={3} placeholder="What did you find useful?" value={commentText(body)} disabled={busy||atLimit} onChange={event=>setBody(withCommentText(body,event.target.value))}/>
                <CommentAttachments body={body} onChange={setBody} disabled={busy||atLimit}/>
                <div className="pm-course-workspace-actions pm-review-submit"><button type="submit" className="pm-guide-button" disabled={busy||!rating}>{busy?'Saving…':'Save review'}</button></div>
            </>}
        </form>
        {status && comments.length>0 && <p className="pm-learn-v3-meta">{status}</p>}
        {error&&!confirm&&<p className="pm-course-practice-error" role="alert">{error}</p>}{message&&<p className="pm-learn-v3-meta" role="status">{message}</p>}
        <Dialog open={confirm!==null} onOpenChange={open=>{if(!busy&&!open)setConfirm(null);}}><DialogContent className="pm-guide-public-shell pm-course-share-dialog" onEscapeKeyDown={e=>{if(busy)e.preventDefault();}} onPointerDownOutside={e=>{if(busy)e.preventDefault();}}>
            <DialogTitle>{confirm==='rating'?'Delete your rating?':'Delete this comment?'}</DialogTitle><DialogDescription>{confirm==='rating'?'Your rating and all its comments will be removed.':'Your rating and other comments will remain unchanged.'}</DialogDescription>
            {error&&<p role="alert" className="pm-course-practice-error">{error}</p>}
            <div className="pm-course-workspace-actions pm-review-submit"><button type="button" className="pm-guide-button is-outline" disabled={busy} onClick={()=>setConfirm(null)}>Cancel</button><button type="button" className="pm-guide-button" disabled={busy} onClick={async()=>{if(!confirm)return;const success=confirm==='rating'?await remove():await save({operation:'remove',comment_id:confirm});if(success){if(confirm==='rating'){setRating(0);setBody('');setEditing(null);}else if(editing===confirm)setEditing(null);setConfirm(null);setMessage('Deleted.');}}}>{busy?'Deleting…':'Delete'}</button></div>
        </DialogContent></Dialog>
    </div>;
}
