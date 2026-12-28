import '../../../css/pm-growth-discussion.css';
import { applicationUrl } from '@/lib/application-url';
import { imageUploadGuidance } from '@/components/pm/imageUploadGuidance';
import { usePage } from '@inertiajs/react';
import { ImageIcon, LoaderCircle, Send, Smile, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { CommentMentionText } from './CommentMentionText';
import { CommentFeedback } from './CommentFeedback';
import { CommentMentionSuggestions, type MentionMember } from './CommentMentionSuggestions';
import { commentMentionAt, insertCommentMention, replyMention, updateCommentMentions, mentionPayload, type CommentMention, type MentionMatch } from './commentMentions';
import { Avatar } from '@/components/pm/Avatar';
import { COMMENT_IMAGE_LENGTH, uploadCommentImage } from '@/lib/comment-images';
import { requestKey } from '@/lib/request-key';
import type { RequestToJoin } from '@/components/home/HomeEngagement';

export type SavedComment = {
    id: number;
    viewer_is_author?: boolean;
    deleted_at?: string | null;
    body: string;
    mentions?: CommentMention[] | null;
    media_url?: string | null;
    created_at: string;
    likes_count: number;
    viewer_liked: boolean;
    viewer_reaction?: import('@/components/home/HomeEngagement').ReactionType | null;
    author: { id?: number; name: string; avatar_path?: string | null; profile_url?: string | null };
    replies: SavedComment[];
    replies_count?: number;
    version?: number | null;
    post_comments_count?: number | null;
    root_replies_count?: number | null;
};

const emojis = ['🙂', '😊', '❤️', '👍', '👏', '🙌', '🎉', '🤝', '💡', '🚀', '😮', '😢'];
const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const maxFileBytes = 5 * 1024 * 1024;
const commentDrafts = new Map<number, { body: string; mentions: CommentMention[] }>();
const MAX_DRAFTS = 24;
let draftViewer = 0;

/** Shared post/discussion comment editor. Scenario replies provide a text-submit callback; post comments use their existing media endpoint. */
export function GrowthCommentComposer({ postId, parentId = null, avatarName, avatarSrc, canInteract, onJoin, onCreated, onSubmitText, onCancel, replyToName, replyToUserId, replyToCommentId, compact = false, allowMedia = true, allowAnonymous = false, maxLength = 2000, unicodeLimit = false, minLength = 2, allowMentions = true, placeholder, submitLabel, bodyValue, onBodyChange, editorLabel, formLabel, describedBy }: {
    postId?: number;
    parentId?: number | null;
    avatarName: string;
    avatarSrc?: string | null;
    canInteract: boolean;
    onJoin: RequestToJoin;
    onCreated?: (comment: SavedComment) => void;
    onSubmitText?: (body: string, mentions: ReturnType<typeof mentionPayload>, anonymous?: boolean) => Promise<void>;
    allowMedia?: boolean; allowAnonymous?:boolean;
    maxLength?: number;
    unicodeLimit?: boolean;
    minLength?: number;
    allowMentions?: boolean;
    placeholder?: string;
    submitLabel?: string;
    /** A caller-owned draft can retain its own autosave and submission lifecycle. */
    bodyValue?: string;
    onBodyChange?: (value: string) => void;
    editorLabel?: string;
    formLabel?: string;
    describedBy?: string;
    onCancel?: () => void;
    replyToName?: string;
    replyToUserId?: number;
    replyToCommentId?: number;
    compact?: boolean;
}) {
    const viewer = usePage<{ auth?: { user?: { id: number } | null } }>().props.auth?.user?.id ?? 0;
    if (draftViewer !== viewer) { commentDrafts.clear(); draftViewer = viewer; }
    const initialMention = parentId !== null ? replyMention(replyToName) : '';
    const [localBody, setLocalBody] = useState(() => parentId !== null ? initialMention : compact || postId === undefined ? '' : (commentDrafts.get(postId)?.body ?? ''));
    const body = bodyValue ?? localBody;
    const setBody = (value: string) => {
        if (bodyValue === undefined) setLocalBody(value);
        else onBodyChange?.(value);
    };
    const [selectedMentions, setSelectedMentions] = useState<CommentMention[]>(() => parentId !== null
        ? (replyToUserId && initialMention ? [{ id: replyToUserId, start: 0, label: initialMention.trimEnd() }] : [])
        : compact || postId === undefined ? [] : commentDrafts.get(postId)?.mentions ?? []);
    const mirror = useRef<HTMLDivElement>(null);
    const mentionId = useId();
    const [mention, setMention] = useState<MentionMatch | null>(null);
    const [suggestions, setSuggestions] = useState<{ match: MentionMatch; members: MentionMember[]; error: string } | null>(null);
    const [activeMention, setActiveMention] = useState(0);
    const [anonymous,setAnonymous]=useState(false);
    const [file, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const [emojiOpen, setEmojiOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [reviewNotice, setReviewNotice] = useState('');
    const submission = useRef<{ key: string; body: string; file: File | null; parentId: number | null; postId: number; mentionsKey: string } | null>(null);
    const sending = useRef(false);
    const animationInput = useRef<HTMLInputElement>(null);
    const photoInput = useRef<HTMLInputElement>(null);
    const editor = useRef<HTMLTextAreaElement>(null);
    const isReply = parentId !== null;
    const rememberDraft = (value: string, mentions: CommentMention[]) => {
        if (compact || postId === undefined || !viewer) return true;
        if (!value) { commentDrafts.delete(postId); return true; }
        if (!commentDrafts.has(postId) && commentDrafts.size >= MAX_DRAFTS) {
            setError('Save or clear another comment draft before starting a new one.');
            return false;
        }
        commentDrafts.set(postId, { body: value, mentions }); return true;
    };
    // Text-only backends carry the picture as a marker in the body; post comments upload it with the request.
    const inlineImage = !allowMedia && Boolean(onSubmitText);
    const media = allowMedia || inlineImage;
    const trimmedLength = Array.from(body.trim()).length;
    const hasOnlyInitialMention = Boolean(initialMention) && body.trim() === initialMention.trim();
    const valid = trimmedLength <= maxLength && ((!hasOnlyInitialMention && trimmedLength >= minLength) || (media && Boolean(file) && (trimmedLength === 0 || hasOnlyInitialMention)));
    const mentionOpen = Boolean(allowMentions && mention && viewer && canInteract && !busy);
    const currentSuggestions = suggestions?.match === mention ? suggestions : null;
    const members = currentSuggestions?.members ?? [];

    useEffect(() => {
        if (!allowMentions || !mention || !viewer || !canInteract || busy) return;
        const request = new AbortController();
        const timer = window.setTimeout(async () => {
            try {
                const response = await fetch(applicationUrl(`/members/mention-suggestions?q=${encodeURIComponent(mention.query.trim())}`), {
                    credentials: 'same-origin', signal: request.signal,
                    headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
                });
                if (!response.ok) throw new Error('Unable to load suggestions. Keep typing or try again.');
                const result = await response.json() as { data: MentionMember[] };
                if (!request.signal.aborted) setSuggestions({ match: mention, members: result.data, error: '' });
            } catch {
                if (!request.signal.aborted) setSuggestions({ match: mention, members: [], error: 'Unable to load suggestions. Keep typing or try again.' });
            }
        }, 250);
        return () => { window.clearTimeout(timer); request.abort(); };
    }, [allowMentions, mention, viewer, canInteract, busy]);

    useEffect(() => {
        if (!file) { setPreview(null); return; }
        const url = URL.createObjectURL(file);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);

    useEffect(() => {
        if (isReply && editor.current) {
            editor.current.focus();
            const end = editor.current.value.length;
            editor.current.setSelectionRange(end, end);
        }
    }, [isReply]);

    useEffect(() => {
        const textarea = editor.current;
        if (!textarea) return;
        textarea.style.height = 'auto';
        textarea.style.height = `${Math.min(textarea.scrollHeight, 192)}px`;
        if (mirror.current) mirror.current.scrollTop = textarea.scrollTop;
    }, [body, selectedMentions]);

    const chooseMention = (member: MentionMember) => {
        if (!mention || !mentionOpen) return;
        const result = insertCommentMention(body, mention, member.name);
        if ((unicodeLimit ? Array.from(result.body).length : result.body.length) > maxLength) { setError('This mention would exceed the comment length limit.'); return; }
        const next = [...updateCommentMentions(body, result.body, selectedMentions).filter(item => item.start !== mention.start), { id: member.id, start: mention.start, label: replyMention(member.name).trimEnd() }];
        if (next.length > 10) { setError('You can mention up to 10 people per comment.'); return; }
        if (!rememberDraft(result.body, next)) return;
        setSelectedMentions(next); setBody(result.body); setMention(null);
        requestAnimationFrame(() => {
            editor.current?.focus();
            editor.current?.setSelectionRange(result.caret, result.caret);
        });
    };

    const handleEditorKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
        if (event.key === 'Enter') event.stopPropagation();
        if (!mentionOpen || event.nativeEvent.isComposing) return;
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setMention(null); }
        else if (members.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            setActiveMention(index => (index + (event.key === 'ArrowDown' ? 1 : -1) + members.length) % members.length);
        } else if (members.length && event.key === 'Enter') {
            event.preventDefault(); chooseMention(members[activeMention] ?? members[0]);
        } else if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
            setMention(null);
        }
    };

    const insertEmoji = (emoji: string) => {
        const start = editor.current?.selectionStart ?? body.length;
        const end = editor.current?.selectionEnd ?? start;
        const value = body.slice(0, start) + emoji + body.slice(end);
        const next = updateCommentMentions(body, value, selectedMentions);
        if ((unicodeLimit ? Array.from(value).length : value.length) > maxLength || !rememberDraft(value, next)) return;
        setSelectedMentions(next); setBody(value);
        setMention(null);
        setEmojiOpen(false);
        requestAnimationFrame(() => {
            editor.current?.focus();
            editor.current?.setSelectionRange(start + emoji.length, start + emoji.length);
        });
    };

    const selectFile = (selected?: File) => {
        if (!media || !selected) return;
        if (!allowed.includes(selected.type) || selected.size > maxFileBytes) {
            setError('Choose a PNG, JPEG, WebP, or GIF image up to 5 MB.');
            return;
        }
        setFile(selected);
        setError('');
    };

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!canInteract) { onJoin(isReply ? 'reply to a comment' : 'comment on a post'); return; }
        if (!valid || sending.current) return;
        sending.current = true;
        setBusy(true); setMention(null); setError(''); setReviewNotice('');
        try {
            if (onSubmitText) {
                const image = inlineImage && file ? await uploadCommentImage(file) : '';
                if (image && body.trim().length + COMMENT_IMAGE_LENGTH > maxLength) throw new Error('Shorten the text a little to attach an image.');
                await onSubmitText([body.trim(), image].filter(Boolean).join('\n'), mentionPayload(body, selectedMentions), allowAnonymous && anonymous);
                setSelectedMentions([]); if (bodyValue === undefined) setBody(''); setFile(null); setEmojiOpen(false);
                return;
            }
            if (postId === undefined) throw new Error('Comment destination is unavailable.');
            const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
            const text = body.trim();
            const mentions = mentionPayload(body, selectedMentions);
            const mentionsKey = JSON.stringify([mentions,allowAnonymous&&anonymous]);
            const intent = submission.current;
            if (!intent || intent.body !== text || intent.file !== file || intent.parentId !== parentId || intent.postId !== postId || intent.mentionsKey !== mentionsKey) {
                submission.current = { key: requestKey(), body: text, file, parentId, postId, mentionsKey };
            }
            const payload = new FormData();
            payload.append('submission_key', submission.current!.key);
            if(allowAnonymous&&anonymous)payload.append('is_anonymous','1');
            if (body.trim()) payload.append('body', body.trim());
            if (file) payload.append('media', file);
            if (parentId !== null) payload.append('parent_id', String(parentId));
            if (mentions.length && replyToCommentId) payload.append('reply_to_id', String(replyToCommentId));
            mentions.forEach((item, index) => { payload.append(`mentions[${index}][id]`, String(item.id)); payload.append(`mentions[${index}][start]`, String(item.start)); });
            const response = await fetch(applicationUrl(`/posts/${postId}/comments`), {
                method: 'POST', credentials: 'same-origin',
                headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': token },
                body: payload,
            });
            if (!response.ok) {
                if (response.status === 409 || response.status === 410) { submission.current = null; throw new Error(response.status === 410 ? 'This comment was deleted. Submit again to create a new comment.' : 'This submission no longer matches the original. Please submit again.'); }
                if (response.status === 429) throw new Error(`You are commenting too quickly. Try again in ${response.headers.get('Retry-After') ?? '60'} seconds.`);
                if (response.status === 419) throw new Error('Session expired. Refresh and try again.');
                if (response.status === 422) {
                    const details = await response.json().catch(() => ({})) as { errors?: Record<string, string[]>; message?: string };
                    throw new Error(Object.values(details.errors ?? {})[0]?.[0] ?? details.message ?? 'Please check your comment.');
                }
                throw new Error('Unable to save your comment. Please try again.');
            }
            const result = await response.json() as { comment: SavedComment; check_status?: string | null };
            submission.current = null;
            if (!result.check_status || result.check_status === 'approved') {
                onCreated?.(result.comment);
            } else {
                setReviewNotice('This comment remains private and has not been published.');
            }
            setSelectedMentions([]); setBody(''); if (!compact && postId !== undefined) commentDrafts.delete(postId); setFile(null); setEmojiOpen(false);
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Unable to save your comment.');
        } finally { sending.current = false; setBusy(false); }
    };

    return <form data-interactive={canInteract} data-feed-pin={Boolean(body || file || busy) || undefined} className={`pm-comment-compose${compact ? ' pm-comment-compose--reply' : ''}${!allowMedia ? ' pm-comment-compose--text-only' : ''}`} onSubmit={event => { void submit(event); }} aria-label={formLabel ?? (isReply ? `Reply to ${replyToName ?? 'comment'}` : 'Write a comment')}>
        <Avatar name={avatarName} src={avatarSrc} size={compact ? 32 : 38} />
        <div className="pm-comment-compose-field">
            <div className="pm-comment-compose-input-row">
            <div className={`pm-comment-editor${selectedMentions.length ? ' pm-comment-editor--highlighted' : ''}`}>
            <div ref={mirror} className="pm-comment-editor-mirror" aria-hidden="true"><CommentMentionText body={body} mentions={selectedMentions}/>{body.endsWith('\n') ? '\u200b' : ''}</div>
            <textarea ref={editor} onScroll={event => { if (mirror.current) mirror.current.scrollTop = event.currentTarget.scrollTop; }} aria-label={editorLabel ?? (isReply ? 'Write a reply' : 'Add a comment')} aria-describedby={describedBy}
                placeholder={placeholder ?? (isReply ? 'Write a reply...' : 'Add a comment...')}
                maxLength={unicodeLimit ? undefined : maxLength} rows={1} value={body}
                onChange={event => {
                    const typed = event.target.value;
                    const value = unicodeLimit ? Array.from(typed).slice(0, maxLength).join('') : typed;
                    const next = updateCommentMentions(body, value, selectedMentions);
                    if (!rememberDraft(value, next)) return;
                    setSelectedMentions(next); setBody(value);
                    setMention(allowMentions ? commentMentionAt(value, event.target.selectionStart, mention) : null);
                    setActiveMention(0);
                }} readOnly={!canInteract || busy}
                aria-autocomplete={mentionOpen ? 'list' : undefined}
                aria-controls={mentionOpen ? mentionId : undefined}
                aria-activedescendant={mentionOpen && members.length ? `${mentionId}-${activeMention}` : undefined}
                onKeyDown={handleEditorKey}
                onBlur={() => setMention(null)}
                onClick={event => { if (mention && (event.currentTarget.selectionStart !== mention.end || event.currentTarget.selectionEnd !== mention.end)) setMention(null); }}
                onFocus={() => { if (!canInteract) onJoin(isReply ? 'reply to a comment' : 'comment on a post'); }}/>
            </div>
            <div className="pm-comment-compose-toolbar">
                <div className="pm-comment-tools">
                    <button type="button" title="Insert emoji" aria-label="Insert emoji" aria-expanded={emojiOpen} disabled={!canInteract || busy} onClick={() => setEmojiOpen(open => !open)}><Smile size={22}/></button>
                    {media && <>
                        <button type="button" title="Attach a GIF, up to 5 MB" aria-label="Attach a GIF" disabled={!canInteract || busy} onClick={() => animationInput.current?.click()}><span className="pm-comment-gif-icon" aria-hidden="true">GIF</span></button>
                        <button type="button" title={`Attach an image, up to 5 MB. ${imageUploadGuidance.flexible}`} aria-label="Attach an image" disabled={!canInteract || busy} onClick={() => photoInput.current?.click()}><ImageIcon size={22}/></button>
                        <input type="file" ref={animationInput} hidden accept="image/gif" onChange={event => { selectFile(event.target.files?.[0]); event.target.value = ''; }}/>
                        <input type="file" ref={photoInput} hidden accept="image/jpeg,image/png,image/webp,image/gif" onChange={event => { selectFile(event.target.files?.[0]); event.target.value = ''; }}/>
                        <small className="pm-media-ratio-hint">Up to 5 MB</small>
                    </>}
                    {isReply && onCancel && <button type="button" title="Cancel reply" aria-label="Cancel reply" disabled={busy} onClick={onCancel}><X size={19}/></button>}
                    <button className="pm-comment-submit" type="submit" aria-label={busy ? (submitLabel ? 'Submitting…' : 'Sending comment') : (submitLabel ?? (isReply ? 'Send reply' : 'Send comment'))} title={submitLabel ?? (isReply ? 'Send reply' : 'Send comment')} disabled={!canInteract || !valid || busy}>
                        {busy ? <LoaderCircle size={21} className="animate-spin" aria-hidden="true"/> : <Send size={21} aria-hidden="true"/>}
                    </button>
                </div>
            </div>
            </div>
            {mentionOpen && <CommentMentionSuggestions id={mentionId} members={members} active={activeMention}
                loading={!currentSuggestions} error={currentSuggestions?.error ?? ''} onChoose={chooseMention} onActive={setActiveMention}/>}
            {body.length > 0 && maxLength < 100000 && <span className="pm-comment-character-count">{Array.from(body).length}/{maxLength}</span>}
            {media && preview && <div className="pm-comment-media-preview"><img src={applicationUrl(preview)} alt="Selected attachment preview"/><span>{file?.name}</span><button type="button" disabled={busy} onClick={() => setFile(null)} aria-label="Remove image"><X size={17}/></button></div>}
            {emojiOpen && <div className="pm-comment-emoji-list" role="group" aria-label="Choose an emoji">{emojis.map(emoji => <button key={emoji} type="button" aria-label={`Insert ${emoji}`} disabled={busy} onClick={() => insertEmoji(emoji)}>{emoji}</button>)}</div>}
            {(reviewNotice || error) && <div className="pm-comment-feedback-stack">
                {reviewNotice && <CommentFeedback tone="info" message={reviewNotice}/>}
                {error && <CommentFeedback tone="error" message={error}/>}
            </div>}
        </div>
        {allowAnonymous && <label className="check pm-comment-anonymous"><input type="checkbox" checked={anonymous} onChange={e=>setAnonymous(e.target.checked)}/> Comment anonymously</label>}
    </form>;
}
