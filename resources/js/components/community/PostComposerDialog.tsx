import { applicationUrl } from '@/lib/application-url';
import { imageUploadGuidance } from '@/components/pm/imageUploadGuidance';
import { router, usePage } from '@inertiajs/react';
import { Bold, FileText, ImagePlus, Italic, List, ListOrdered, Smile, Trash2, Underline, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { DashboardAvatar } from '@/components/dashboard/DashboardAvatar';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { PMDropdown } from '@/components/pm/PMDropdown';
import type { DashboardPlan } from '@/types/dashboard';

export type EditablePost = { id: number; title?: string | null; body: string; image_path?: string | null; topic?: string; tags?: string[] | null; is_anonymous?: boolean; visibility?: string };
export type PostDraft = EditablePost & { updated_at: string };
export type PostUpdate = { body: string; image_path: string | null; status?: string; title?: string | null; topic?: string; tags?: string[] };
const emojiList = ['🙂', '😊', '👏', '🙌', '🎉', '💡', '👍', '🚀', '❤️', '🤝', '💬', '✅'];

/** Stored post types with their own fields. Sent to the server, so i18n-skip. */
const GENERAL = 'General Post', DISCUSSION = 'Discussion', POLL = 'Poll';
const csrf = () => document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';

/** Serialize the same safe formatting subset as the shared PostContent renderer. */
function editorText(root: HTMLElement): string {
    const walk = (node: Node): string => {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
        if (node.nodeType !== Node.ELEMENT_NODE) return '';
        const element = node as HTMLElement;
        const tag = element.tagName.toLowerCase();
        if (tag === 'br') return '\n';
        const text = Array.from(node.childNodes).map(walk).join('');
        if (tag === 'strong' || tag === 'b') return text ? `**${text}**` : '';
        if (tag === 'i' || tag === 'em') return text ? `*${text}*` : '';
        if (tag === 'u') return text ? `++${text}++` : '';
        if (tag === 'li') return `${element.parentElement?.tagName === 'OL' ? `${Array.from(element.parentElement.children).indexOf(element) + 1}.` : '-'} ${text.trim()}\n`;
        if (tag === 'div' || tag === 'p') return `${text}\n`;
        return text;
    };
    return Array.from(root.childNodes).map(walk).join('').replace(/\n{3,}/g, '\n\n').trim();
}

/** Show stored formatting in the editor as it will appear, instead of its symbols. Text nodes only, never HTML. */
function fillEditor(root: HTMLElement, text: string) {
    const inline = (parent: HTMLElement, line: string) => {
        const pattern = /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\+\+([^+\n]+)\+\+/g;
        let from = 0;
        for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
            parent.append(line.slice(from, match.index));
            const mark = document.createElement(match[1] ? 'b' : match[2] ? 'i' : 'u');
            mark.textContent = match[1] ?? match[2] ?? match[3];
            parent.append(mark);
            from = pattern.lastIndex;
        }
        parent.append(line.slice(from));
    };
    root.replaceChildren();
    if (!text) return;
    let list = null as HTMLElement | null;
    for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
        const item = line.match(/^\s*([-*]|\d+\.)\s+(.+)$/);
        if (item) {
            const tag = /\d/.test(item[1]) ? 'OL' : 'UL';
            if (list?.tagName !== tag) { list = document.createElement(tag); root.append(list); }
            const entry = document.createElement('li');
            inline(entry, item[2]);
            list.append(entry);
            continue;
        }
        list = null;
        const block = document.createElement('div');
        if (line) inline(block, line); else block.append(document.createElement('br'));
        root.append(block);
    }
}

/** The one post form: Home, Community, drafts and editing all use it. */
export function PostComposerDialog({ open, onClose, plan = 'free', editPost, onUpdated, initialType = GENERAL, initialSubject = '', returnTo = 'dashboard', formats = [], topics = [], drafts = [] }: {
    formats?: string[];
    topics?: string[];
    drafts?: PostDraft[];
    open: boolean;
    onClose: () => void;
    plan?: DashboardPlan;
    editPost?: EditablePost | null;
    onUpdated?: (updated: PostUpdate) => void;
    initialType?: string;
    initialSubject?: string;
    returnTo?: 'dashboard' | 'community';
}) {
    const { auth, memberShell } = usePage<{ memberShell?: { featureAccess?: { anonymous?: boolean } }; auth?: { user?: { name: string; avatar_path?: string | null; settings?: { anonymous_by_default?: boolean } } | null } }>().props;
    const name = auth?.user?.name ?? 'Member';
    const [identity, setIdentity] = useState('named');
    const [audience, setAudience] = useState('public');
    const [topic, setTopic] = useState<string>(initialType);
    const [title, setTitle] = useState('');
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('');
    const [image, setImage] = useState<File | null>(null);
    const [removeImage, setRemoveImage] = useState(false);
    const [preview, setPreview] = useState<string | null>(null);
    const [pollOptions, setPollOptions] = useState(['', '']);
    const [busy, setBusy] = useState(false);
    const [emojiOpen, setEmojiOpen] = useState(false);
    const [error, setError] = useState('');
    const [draft, setDraft] = useState<PostDraft | null>(null);
    const [dragging, setDragging] = useState(false);
    const [catalog, setCatalog] = useState<{ formats: string[]; topics: string[] } | null>(null);
    const editor = useRef<HTMLDivElement>(null);
    const dialogTitle = useRef<HTMLHeadingElement>(null);
    const opener = useRef<HTMLElement | null>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    const editing = Boolean(editPost);
    const canAnonymous = memberShell?.featureAccess?.anonymous ?? (plan === 'premium' || plan === 'pro');
    const anonymousByDefault = canAnonymous && auth?.user?.settings?.anonymous_by_default === true;

    useEffect(() => {
        if (!open) return;
        load(editPost ?? null);
        setDraft(null);
        setBusy(false);
        // Only a fresh opening may replace what the member is writing.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, editPost?.id]);
    // The edit window opens from any page, so it fetches the choices that page does not carry.
    const needsCatalog = open && editing && !formats.length && !catalog;
    useEffect(() => {
        if (!needsCatalog) return;
        const request = new AbortController();
        fetch(applicationUrl('/community/post-options'), { signal: request.signal, credentials: 'same-origin', headers: { Accept: 'application/json' } })
            .then(response => { if (!response.ok) throw new Error(); return response.json(); }).then(setCatalog)
            .catch(() => { if (!request.signal.aborted) setError('Unable to load post options. Close and retry.'); });
        return () => request.abort();
    }, [needsCatalog]);
    useEffect(() => {
        if (!image) { setPreview(null); return; }
        const url = URL.createObjectURL(image);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [image]);

    function load(source: EditablePost | null) {
        setIdentity((source ? source.is_anonymous : anonymousByDefault) ? 'anonymous' : 'named');
        setAudience(source?.visibility === 'members' || source?.visibility === 'only_me' ? source.visibility : 'public');
        setTopic(source?.topic ?? initialType);
        setTitle(source?.title ?? '');
        const chosen = source ? source.tags?.[0] ?? '' : initialSubject;
        setSubject(editPost || topics.includes(chosen) ? chosen : '');
        setBody(source?.body ?? '');
        // A quick reopen can reuse the editor during the dialog's exit animation.
        if (editor.current) fillEditor(editor.current, source?.body ?? '');
        setImage(null);
        setRemoveImage(false);
        setPollOptions(['', '']);
        setEmojiOpen(false);
        setError('');
    }
    const openDraft = (item: PostDraft) => {
        if ((body.trim() || image) && !window.confirm('Replace what you have written with this draft?')) return;
        setDraft(item); load(item);
    };
    const deleteDraft = async (item: PostDraft) => {
        if (!window.confirm('Delete this draft?')) return;
        const response = await fetch(applicationUrl(`/posts/${item.id}`), { method: 'DELETE', credentials: 'same-origin',
            headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf() }, body: JSON.stringify({ confirmation: 'DELETE' }) }).catch(() => null);
        if (response?.ok) router.reload({ only: ['drafts'] }); else setError('Could not delete the draft.');
    };

    const stored: EditablePost | null = editPost ?? draft;
    const topicChoices = Array.from(new Set([...(editPost?.tags ?? []), ...(topics.length ? topics : catalog?.topics ?? [])]));
    // Only a discussion asks for a topic and title. Posts that already have them stay editable.
    const showDetails = topic === DISCUSSION || Boolean(stored?.title || stored?.tags?.length);
    const characterCount = Array.from(body).length;
    // Same limit the server applies; an older, longer post can still be edited.
    const bodyLimit = Math.max(3000, Array.from(editPost?.body ?? '').length);
    // A published post or a draft cannot turn into a poll, because its choices are set when it is created.
    const postTypes = Array.from(new Set([topic, GENERAL, ...(formats.length ? formats : catalog?.formats ?? []), POLL])).filter(value => value === topic || value !== POLL || !stored)
        .sort((a, b) => Number(b === GENERAL) - Number(a === GENERAL));
    const pollReady = editing || topic !== POLL || (pollOptions.length >= 2 && pollOptions.every(option => option.trim()) && new Set(pollOptions.map(option => option.trim().toLowerCase())).size === pollOptions.length);
    const hasMedia = Boolean(image || (stored?.image_path && !removeImage));
    const canSubmit = !busy && characterCount <= bodyLimit && (body.trim().length > 0 || hasMedia) && pollReady;
    const close = () => { if (!busy) onClose(); };
    const chooseFile = (file?: File) => {
        if (!file) return;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
            setError('Choose a JPG, PNG, or WebP image up to 5 MB.');
            if (fileInput.current) fileInput.current.value = '';
            return;
        }
        setError(''); setImage(file); setRemoveImage(false);
    };
    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (busy) return;
        const asDraft = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === 'draft';
        const text = editor.current ? editorText(editor.current) : body;
        if (!text && !hasMedia) { setError('Write a post or attach an image.'); return; }
        if (Array.from(text).length > bodyLimit) { setError('Your post is too long. Shorten it and try again.'); return; }
        if (!editPost && !asDraft && topic === DISCUSSION && topics.length > 0 && !subject) { setError('Choose a topic for your post.'); document.getElementById('pm-compose-topic')?.focus(); return; }
        if (!pollReady) { setError('Add at least two different poll choices.'); return; }
        setBusy(true); setError('');
        const payload = new FormData();
        payload.append('body', text);
        if (image) payload.append('image', image);
        if (editPost) {
            payload.append('_method', 'PATCH');
            if (removeImage) payload.append('remove_image', '1');
            if (editPost.topic !== POLL) payload.append('topic', topic);
            if (showDetails) { payload.append('title', title.trim()); payload.append('growth_topic', subject); }
            fetch(applicationUrl(`/posts/${editPost.id}`), {
                method: 'POST', credentials: 'same-origin', body: payload,
                headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': csrf() },
            }).then(async response => {
                if (!response.ok) {
                    if (response.status === 429) {
                        const seconds = Math.max(1, Number(response.headers.get('Retry-After')) || 60);
                        throw new Error(`Too many edits. Try again in ${seconds} seconds.`);
                    }
                    const result = await response.json().catch(() => null) as { errors?: Record<string, string[]> } | null;
                    throw new Error(result?.errors ? Object.values(result.errors)[0]?.[0] : response.status === 419 ? 'Session expired. Refresh and try again.' : 'Unable to update your post.');
                }
                const result = await response.json() as PostUpdate;
                onUpdated?.(result);
                onClose();
                if (!onUpdated) router.reload();
            }).catch(reason => setError(reason instanceof Error ? reason.message : 'Unable to update the post.')).finally(() => setBusy(false));
        } else {
            payload.append('topic', topic);
            if (asDraft) payload.append('save_as_draft', '1');
            if (draft) payload.append('draft_id', String(draft.id));
            if (draft && removeImage && !image) payload.append('remove_image', '1');
            if (showDetails && subject) payload.append('growth_topic', subject);
            if (showDetails && title.trim()) payload.append('title', title.trim());
            payload.append('visibility', audience);
            payload.append('is_anonymous', identity === 'anonymous' && audience !== 'only_me' ? '1' : '0');
            payload.append('return_to', returnTo);
            if (topic === POLL) pollOptions.forEach((option, index) => payload.append(`poll_options[${index}]`, option.trim()));
            router.post(applicationUrl('/posts'), payload, {
                preserveScroll: true, forceFormData: true,
                onSuccess: () => {
                    setBusy(false);
                    onClose();
                },
                onError: errors => {
                    setBusy(false);
                    setError(Object.values(errors)[0] ?? 'Unable to publish your post.');
                },
                onFinish: () => setBusy(false),
            });
        }
    };
    const insertText = (text: string) => {
        editor.current?.focus();
        document.execCommand('insertText', false, text);
        if (editor.current) setBody(editorText(editor.current));
        setEmojiOpen(false);
    };
    const format = (command: string) => {
        editor.current?.focus();
        document.execCommand(command, false);
        if (editor.current) setBody(editorText(editor.current));
    };

    return <Dialog open={open} onOpenChange={next => { if (!next) close(); }}>
        <DialogContent className="pm-compose-dialog pm-compose-prototype" overlayClassName="pm-compose-overlay" closeClassName="pm-compose-close" aria-describedby="pm-compose-help" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onInteractOutside={event => { if (busy) event.preventDefault(); }}
            onOpenAutoFocus={event => {
                event.preventDefault();
                opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
                if (editor.current && !editor.current.childNodes.length) fillEditor(editor.current, editPost?.body ?? body);
                if (window.matchMedia('(pointer: fine) and (min-width: 42rem)').matches) editor.current?.focus();
                else dialogTitle.current?.focus();
            }} onCloseAutoFocus={event => {
                if (opener.current?.isConnected) { event.preventDefault(); opener.current.focus(); }
            }}>
            <DialogTitle ref={dialogTitle} tabIndex={-1} className="pm-compose-title">{editing ? 'Edit post' : draft ? 'Edit draft' : 'Create a post'}</DialogTitle>
            <DialogDescription id="pm-compose-help" className="pm-compose-sr-description">Share your experience with the community. Only your text and selected audience are shared.</DialogDescription>
            <form className="pm-compose-form" noValidate onSubmit={submit}>
                <div className="pm-compose-scroll-region">
            {!editing && !draft && drafts.length > 0 && <details className="pm-compose-drafts"><summary><FileText size={18} aria-hidden="true"/><span>Drafts ({drafts.length})</span></summary><ul>{drafts.map(item => <li key={item.id}>
                <button type="button" className="pm-compose-draft-open" onClick={() => openDraft(item)}><strong>{item.title || item.body.slice(0, 70) || 'Image draft'}</strong><small>Saved {new Date(item.updated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · Continue editing</small></button>
                <button type="button" className="pm-compose-draft-delete" aria-label="Delete draft" title="Delete draft" onClick={() => void deleteDraft(item)}><Trash2 size={18} aria-hidden="true"/></button></li>)}</ul></details>}
            <div className="pm-compose-identity-bar">
                <DashboardAvatar name={identity === 'anonymous' && audience !== 'only_me' ? 'Anonymous member' : name} size={40} src={identity === 'anonymous' && audience !== 'only_me' ? null : auth?.user?.avatar_path}/>
                {editing ? <strong>{editPost?.is_anonymous ? 'Anonymous member' : name}</strong> : <div className="pm-compose-identity-choice"><label htmlFor="pm-compose-identity">Post as</label><PMDropdown id="pm-compose-identity" value={audience === 'only_me' ? 'named' : identity} onValueChange={setIdentity} options={[{ value: 'named', label: name }, ...(canAnonymous && audience !== 'only_me' ? [{ value: 'anonymous', label: 'Post anonymously' }] : [])]} placeholder="Post as" required /></div>}
                <div className="pm-compose-audience"><label htmlFor="pm-compose-audience">Audience</label>
                    {editing ? <span>{audience === 'public' ? 'Public' : audience === 'members' ? 'Community members only' : 'Only me'}</span> : <PMDropdown id="pm-compose-audience" value={audience} onValueChange={setAudience} options={[{ value: 'public', label: 'Public' }, { value: 'members', label: 'Community members only' }, { value: 'only_me', label: 'Only me' }]} placeholder="Audience" required />}
                </div>
            </div>
            {!editing && audience === 'only_me' && <p className="pm-compose-anon-note">Only you can see this post. It is not shared with the community.</p>}
            {!editing && audience !== 'only_me' && identity === 'anonymous' && <p className="pm-compose-anon-note">Viewers will see Anonymous member. PMwaypoint administrators can see your identity. Your post will appear after administrator approval.</p>}
                <>
                    <div className="pm-compose-details">
                        <div className="pm-compose-detail"><label htmlFor="pm-compose-type">Post type</label><PMDropdown id="pm-compose-type" value={topic} onValueChange={value => { setTopic(value); setError(''); }} disabled={busy || editPost?.topic === POLL} required placeholder="Choose a post type" options={postTypes.map(value => ({ value, label: value }))}/></div>
                        {showDetails && topicChoices.length > 0 && <div className="pm-compose-detail"><label htmlFor="pm-compose-topic">Topic</label><PMDropdown id="pm-compose-topic" value={subject} onValueChange={value => { setSubject(value); setError(''); }} disabled={busy} required={topic === DISCUSSION} invalid={Boolean(error) && topic === DISCUSSION && !subject} placeholder="Choose a topic" options={topicChoices.map(value => ({ value, label: value }))}/></div>}
                    </div>
                    {showDetails && <div className="pm-compose-detail"><label htmlFor="pm-compose-title-input">Title (optional)</label><input id="pm-compose-title-input" className="pm-compose-title-input" value={title} onChange={event => setTitle(event.target.value)} maxLength={120} disabled={busy} placeholder="Give your post a title"/></div>}
                </>
                <div className={`pm-compose-editor-field${dragging ? ' is-dragging' : ''}`}
                    onDragOver={event => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragging(true); } }}
                    onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
                    onDrop={event => { setDragging(false); if (event.dataTransfer.files.length) { event.preventDefault(); if (!busy) chooseFile(event.dataTransfer.files[0]); } }}>
                <div ref={editor} className="pm-compose-editor" contentEditable={!busy} role="textbox" aria-label="Post content" aria-multiline="true" data-placeholder={topic === 'Question' ? 'Ask the community a question...' : topic === 'Poll' ? 'What would you like to ask?' : 'Share your thoughts...'} suppressContentEditableWarning onInput={() => { if (editor.current) setBody(editorText(editor.current)); }} onPaste={event => { event.preventDefault(); const pasted = event.clipboardData.files[0]; if (pasted) chooseFile(pasted); else insertText(event.clipboardData.getData('text/plain')); }} />
                {(preview || (stored?.image_path && !removeImage)) && <div className="pm-compose-image"><img alt="Post image preview" src={preview ?? applicationUrl(stored?.image_path ?? '')}/><button type="button" onClick={() => { setImage(null); setRemoveImage(true); if (fileInput.current) fileInput.current.value = ''; }} aria-label="Remove image"><X size={18}/></button></div>}

                <input ref={fileInput} type="file" className="pm-compose-file" accept="image/png,image/jpeg,image/webp" aria-label="Attach a post image" onChange={event => chooseFile(event.target.files?.[0])}/>
                <div className="pm-compose-toolbar" role="toolbar" aria-label="Format your post">
                    <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => format('bold')} aria-label="Bold"><Bold size={18}/></button>
                    <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => format('italic')} aria-label="Italic"><Italic size={18}/></button>
                    <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => format('underline')} aria-label="Underline"><Underline size={18}/></button>
                    <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => format('insertUnorderedList')} aria-label="Bulleted list"><List size={18}/></button>
                    <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => format('insertOrderedList')} aria-label="Numbered list"><ListOrdered size={18}/></button>
                    <span className="pm-compose-tool-divider"/>
                    <button type="button" disabled={busy} aria-pressed={hasMedia} onClick={() => fileInput.current?.click()} aria-label={hasMedia ? 'Change image' : 'Add image'} title={imageUploadGuidance.flexible}><ImagePlus size={18}/></button>
                    <button type="button" onClick={() => setEmojiOpen(v => !v)} aria-expanded={emojiOpen} aria-label="Insert emoji"><Smile size={18}/></button>
                </div>
                {emojiOpen && <div className="pm-compose-emojis">{emojiList.map(emoji => <button key={emoji} type="button" onClick={() => insertText(emoji)}>{emoji}</button>)}</div>}
                </div>
                {topic === POLL && !editing && <div className="pm-compose-poll-options"><label>Poll choices</label>{pollOptions.map((option, index) => <div key={index} className="pm-compose-poll-choice"><input aria-label={`Poll choice ${index + 1}`} maxLength={120} value={option} onChange={event => setPollOptions(prev => prev.map((value, i) => i === index ? event.target.value : value))} placeholder={`Option ${index + 1}`}/>{pollOptions.length > 2 && <button type="button" aria-label={`Remove choice ${index + 1}`} onClick={() => setPollOptions(prev => prev.filter((_, i) => i !== index))}><X size={16}/></button>}</div>)}{pollOptions.length < 4 && <button type="button" className="pm-compose-add-option" onClick={() => setPollOptions(prev => [...prev, ''])}>+ Add option</button>}</div>}
                </div>
                {error && <p className="pm-post-action-error pm-compose-error" role="alert">{error}</p>}
                <div className="pm-compose-footer"><span>{characterCount} / {bodyLimit}</span><div className="pm-compose-footer-actions">{!editing && topic !== POLL && <button className="pm-button pm-button-outline" type="submit" value="draft" disabled={!canSubmit}>Save draft</button>}<button className="pm-button" type="submit" value="publish" disabled={!canSubmit}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Post'}</button></div></div>
            </form>
        </DialogContent>
    </Dialog>;
}
