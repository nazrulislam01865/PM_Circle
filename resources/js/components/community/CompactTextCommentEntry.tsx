import { usePage } from '@inertiajs/react';
import { LoaderCircle, Send, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Avatar } from '@/components/pm/Avatar';
import { CommentAttachments, commentText, withCommentText } from './CommentAttachments';

/** Visual companion for callback-owned text-only discussion forms. The caller
 * keeps its own submit, processing, error and draft/reset lifecycle. */
export function CompactTextCommentEntry({ id, label, body, onChange, placeholder, maxLength, busy, disabled = false, submitDisabled, submitLabel, required = false, reply = false, onCancel }: {
    id: string;
    label: string;
    body: string;
    onChange: (body: string) => void;
    placeholder?: string;
    maxLength: number;
    busy: boolean;
    disabled?: boolean;
    submitDisabled: boolean;
    submitLabel: string;
    required?: boolean;
    reply?: boolean;
    onCancel?: () => void;
}) {
    const viewer = usePage<{ auth?: { user?: { name: string; avatar_path?: string | null } | null } }>().props.auth?.user;
    const input = useRef<HTMLTextAreaElement>(null);
    useEffect(() => {
        const node = input.current;
        if (!node) return;
        node.style.height = 'auto';
        node.style.height = `${Math.min(node.scrollHeight, 192)}px`;
    }, [body]);
    const text = commentText(body);

    return <div className={`pm-comment-compose pm-comment-compose--text-only${reply ? ' pm-comment-compose--reply' : ''}`}>
        {viewer && <Avatar name={viewer.name} src={viewer.avatar_path} size={reply ? 32 : 38} disableDemoFallback/>}
        <div className="pm-comment-compose-field">
            <div className="pm-comment-compose-input-row">
                <div className="pm-comment-editor">
                    <textarea ref={input} id={id} aria-label={label} rows={1} value={text} onChange={event => onChange(withCommentText(body, event.target.value))} placeholder={placeholder ?? label} maxLength={maxLength - (body.length - text.length)} required={required && text === body} disabled={busy || disabled}/>
                </div>
                <div className="pm-comment-compose-toolbar"><div className="pm-comment-tools">
                    {onCancel && <button type="button" aria-label="Cancel reply" title="Cancel reply" disabled={busy} onClick={onCancel}><X size={19} aria-hidden="true"/></button>}
                    <button className="pm-comment-submit" type="submit" aria-label={busy ? 'Sending comment' : submitLabel} title={submitLabel} disabled={busy || submitDisabled}>
                        {busy ? <LoaderCircle size={21} className="animate-spin" aria-hidden="true"/> : <Send size={21} aria-hidden="true"/>}
                    </button>
                </div></div>
            </div>
            <CommentAttachments body={body} onChange={onChange} disabled={busy || disabled}/>
        </div>
    </div>;
}
