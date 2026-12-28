import { applicationUrl } from '@/lib/application-url';
import { imageUploadGuidance } from '@/components/pm/imageUploadGuidance';
import { router, usePage } from '@inertiajs/react';
import { Bold, ImagePlus, Italic, List, ListOrdered, Smile, Underline, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { DashboardAvatar } from '@/components/dashboard/DashboardAvatar';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { PMDropdown } from '@/components/pm/PMDropdown';
import type { DashboardPlan } from '@/types/dashboard';
import { postAudiences, postComposerTypes, type PostComposerTopic } from './postComposerTypes';

export type EditablePost = { id: number; body: string; image_path?: string | null; topic?: string; title?: string | null; tags?: string[] | null; poll_options?: { id: number; label: string }[]; is_anonymous?: boolean; visibility?: string };
const emojiList = ['🙂', '😊', '👏', '🙌', '🎉', '💡', '👍', '🚀', '❤️', '🤝', '💬', '✅'];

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

export function PostComposerDialog({ open, onClose, plan = 'free', editPost, onUpdated, initialTopic = 'From my project', returnTo = 'dashboard' }: {
    open: boolean;
    onClose: () => void;
    plan?: DashboardPlan;
    editPost?: EditablePost | null;
    onUpdated?: (updated: { body: string; image_path: string | null; status?: string }) => void;
    initialTopic?: PostComposerTopic;
    returnTo?: 'dashboard' | 'community';
}) {
    const { auth, memberShell, growthFormats, growthTopics } = usePage<{ growthFormats?: string[]; growthTopics?: string[]; memberShell?: { featureAccess?: { anonymous?: boolean } }; auth?: { user?: { name: string; avatar_path?: string | null; settings?: { anonymous_by_default?: boolean } } | null } }>().props;
    const name = auth?.user?.name ?? 'Member';
    const [identity, setIdentity] = useState('named');
    const [audience, setAudience] = useState('public');
    const [topic, setTopic] = useState<string>(initialTopic);
    const [title, setTitle] = useState('');
    const [growthTopic, setGrowthTopic] = useState('');
    const [editOptions, setEditOptions] = useState<{formats: string[]; topics: string[]} | null>(null);
    const [body, setBody] = useState('');
    const [image, setImage] = useState<File | null>(null);
    const [removeImage, setRemoveImage] = useState(false);
    const [preview, setPreview] = useState<string | null>(null);
    const [pollOptions, setPollOptions] = useState(['', '']);
    const [busy, setBusy] = useState(false);
    const [emojiOpen, setEmojiOpen] = useState(false);
    const [error, setError] = useState('');
    const editor = useRef<HTMLDivElement>(null);
    const dialogTitle = useRef<HTMLHeadingElement>(null);
    const opener = useRef<HTMLElement | null>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    const editing = Boolean(editPost);
    const canAnonymous = memberShell?.featureAccess?.anonymous ?? (plan === 'premium' || plan === 'pro');
    const anonymousByDefault = canAnonymous && auth?.user?.settings?.anonymous_by_default === true;

    useEffect(() => {
        if (!open) return;
        setIdentity((editPost ? editPost.is_anonymous : anonymousByDefault) ? 'anonymous' : 'named');
        setAudience(editPost?.visibility ?? 'public');
        setTitle(editPost?.title ?? '');
        setGrowthTopic(editPost?.tags?.[0] ?? '');
        setTopic(editPost?.topic ?? initialTopic);
        setBody(editPost?.body ?? '');
        // A quick reopen can reuse the editor during the dialog's exit animation.
        if (editor.current) editor.current.textContent = editPost?.body ?? '';
        setImage(null);
        setRemoveImage(false);
        setPollOptions(['', '']);
        setBusy(false);
        setEmojiOpen(false);
        setError('');
    }, [open, editPost, initialTopic, anonymousByDefault]);
    useEffect(() => {
        if (!image) { setPreview(null); return; }
        const url = URL.createObjectURL(image);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [image]);

    useEffect(() => {
        if (!open || !editing || (growthFormats && growthTopics)) return;
        const controller = new AbortController();
        fetch(applicationUrl('/community/post-options'), {credentials:'same-origin', headers:{Accept:'application/json'},signal:controller.signal})
            .then(r => r.ok ? r.json() : null).then(value => {
                if (!controller.signal.aborted && Array.isArray(value?.formats) && Array.isArray(value?.topics)) setEditOptions(value);
            }).catch(() => { /* Stored metadata remains editable when the option list is unavailable. */ });
        return () => controller.abort();
    }, [open, editing, growthFormats, growthTopics]);
    const availableFormats = growthFormats ?? editOptions?.formats ?? [];
    const availableTopics = growthTopics ?? editOptions?.topics ?? [];
    const typeSelection = topic === 'Poll' ? 'Poll' : ['Ask the community', 'Question', 'Questions'].includes(topic) ? 'Ask the community' : 'From my project';
    const characterLimit = Math.max(5000, Array.from(editPost?.body ?? '').length);
    const characterCount = Array.from(body).length;
    const pollReady = editing || topic !== 'Poll' || (pollOptions.length >= 2 && pollOptions.every(option => option.trim()) && new Set(pollOptions.map(option => option.trim().toLowerCase())).size === pollOptions.length);
    const hasMedia = Boolean(image || (editPost?.image_path && !removeImage));
    const canSubmit = !busy && characterCount <= characterLimit && (body.trim().length > 0 || hasMedia) && pollReady;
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
        const text = editor.current ? editorText(editor.current) : body;
        if (!text && !hasMedia) { setError('Write a post or attach an image.'); return; }
        if (Array.from(text).length > characterLimit) { setError('Post text cannot exceed '+characterLimit.toLocaleString()+' characters.'); return; }
        if (!pollReady) { setError('Add at least two different poll choices.'); return; }
        setBusy(true); setError('');
        const payload = new FormData();
        payload.append('body', text);
        payload.append('visibility', audience);
        if (image) payload.append('image', image);
        if (editPost) {
            payload.append('_method', 'PATCH');
            if (title !== (editPost.title ?? '')) payload.append('title', title);
            if (growthTopic !== (editPost.tags?.[0] ?? '')) payload.append('growth_topic', growthTopic);
            if (topic !== editPost.topic && editPost.topic !== 'Poll') payload.append('topic', topic);
            if (removeImage) payload.append('remove_image', '1');
            fetch(applicationUrl(`/posts/${editPost.id}`), {
                method: 'POST', credentials: 'same-origin', body: payload,
                headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '' },
            }).then(async response => {
                if (!response.ok) {
                    if (response.status === 429) {
                        const seconds = Math.max(1, Number(response.headers.get('Retry-After')) || 60);
                        throw new Error(`Too many edits. Try again in ${seconds} seconds.`);
                    }
                    const result = await response.json().catch(() => null) as { errors?: Record<string, string[]> } | null;
                    throw new Error(result?.errors ? Object.values(result.errors)[0]?.[0] : response.status === 419 ? 'Session expired. Refresh and try again.' : 'Unable to update your post.');
                }
                const result = await response.json() as { body: string; image_path: string | null; status?: string };
                onUpdated?.(result);
                onClose();
                if (!onUpdated || audience !== (editPost.visibility ?? 'public') || title !== (editPost.title ?? '') || growthTopic !== (editPost.tags?.[0] ?? '') || topic !== editPost.topic) router.reload();
            }).catch(reason => setError(reason instanceof Error ? reason.message : 'Unable to update the post.')).finally(() => setBusy(false));
        } else {
            payload.append('topic', topic);
            payload.append('is_anonymous', identity === 'anonymous' ? '1' : '0');
            payload.append('return_to', returnTo);
            if (topic === 'Poll') pollOptions.forEach((option, index) => payload.append(`poll_options[${index}]`, option.trim()));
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
                if (editor.current) editor.current.textContent = editPost?.body ?? body;
                if (window.matchMedia('(pointer: fine) and (min-width: 42rem)').matches) editor.current?.focus();
                else dialogTitle.current?.focus();
            }} onCloseAutoFocus={event => {
                if (opener.current?.isConnected) { event.preventDefault(); opener.current.focus(); }
            }}>
            <DialogTitle ref={dialogTitle} tabIndex={-1} className="pm-compose-title">{editing ? 'Edit post' : 'Create a post'}</DialogTitle>
            <DialogDescription id="pm-compose-help" className="pm-compose-sr-description">Share your experience with the community. Only your text and selected audience are shared.</DialogDescription>
            <form className="pm-compose-form" onSubmit={submit}>
                <div className="pm-compose-scroll-region">
            <div className="pm-compose-identity-bar">
                <DashboardAvatar name={identity === 'anonymous' ? 'Anonymous member' : name} size={40} src={identity === 'anonymous' ? null : auth?.user?.avatar_path}/>
                <div className="pm-compose-identity-choice"><label htmlFor="pm-compose-identity">Post as</label><PMDropdown id="pm-compose-identity" disabled={editing || busy} value={identity} onValueChange={setIdentity} options={[{ value: 'named', label: name }, ...((canAnonymous || editPost?.is_anonymous) ? [{ value: 'anonymous', label: 'Post anonymously' }] : [])]} placeholder="Post as" required /></div>
                <div className="pm-compose-audience"><label htmlFor="pm-compose-audience">Audience</label>
                    <PMDropdown id="pm-compose-audience" value={audience} onValueChange={setAudience} options={postAudiences} placeholder="Audience" required disabled={busy} />
                </div>
            </div>
            {!editing && audience !== 'private' && identity === 'anonymous' && <p className="pm-compose-anon-note">Viewers will see Anonymous member. PMwaypoint administrators can see your identity. Your post will appear after administrator approval.</p>}
                <div className="pm-compose-editor-field">
                <div ref={editor} className="pm-compose-editor" contentEditable={!busy} role="textbox" aria-label="Post content" aria-multiline="true" data-placeholder={topic === 'Ask the community' ? 'Ask the community a question...' : topic === 'Poll' ? 'What would you like to ask?' : 'Share your thoughts...'} suppressContentEditableWarning onInput={() => { if (editor.current) setBody(editorText(editor.current)); }} onPaste={event => { event.preventDefault(); insertText(event.clipboardData.getData('text/plain')); }} />
                {(preview || (editPost?.image_path && !removeImage)) && <div className="pm-compose-image"><img alt="Post image preview" src={preview ?? applicationUrl(editPost?.image_path ?? '')}/><button type="button" onClick={() => { setImage(null); setRemoveImage(true); if (fileInput.current) fileInput.current.value = ''; }} aria-label="Remove image"><X size={18}/></button></div>}

                <input ref={fileInput} type="file" className="pm-compose-file" accept="image/png,image/jpeg,image/webp" aria-label="Attach a post image" onChange={event => chooseFile(event.target.files?.[0])}/>
                <div className="pm-compose-toolbar" role="toolbar" aria-label="Format your post">
                    <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => format('bold')} aria-label="Bold"><Bold size={18}/></button>
                    <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => format('italic')} aria-label="Italic"><Italic size={18}/></button>
                    <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => format('underline')} aria-label="Underline"><Underline size={18}/></button>
                    <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => format('insertUnorderedList')} aria-label="Bulleted list"><List size={18}/></button>
                    <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => format('insertOrderedList')} aria-label="Numbered list"><ListOrdered size={18}/></button>
                    <span className="pm-compose-tool-divider"/>
                    <button type="button" onClick={() => setEmojiOpen(v => !v)} aria-expanded={emojiOpen} aria-label="Insert emoji"><Smile size={18}/></button>
                    <button type="button" onClick={() => fileInput.current?.click()} aria-label="Attach image" title={`JPG, PNG or WebP, up to 5 MB. ${imageUploadGuidance.flexible}`}><ImagePlus size={18}/></button><small className="pm-media-ratio-hint">{imageUploadGuidance.flexibleShort} · Up to 5 MB</small>
                </div>
                {emojiOpen && <div className="pm-compose-emojis">{emojiList.map(emoji => <button key={emoji} type="button" onClick={() => insertText(emoji)}>{emoji}</button>)}</div>}
                </div>
                {topic === 'Poll' && !editing && <div className="pm-compose-poll-options"><label>Poll choices</label>{pollOptions.map((option, index) => <div key={index} className="pm-compose-poll-choice"><input aria-label={`Poll choice ${index + 1}`} maxLength={120} value={option} onChange={event => setPollOptions(prev => prev.map((value, i) => i === index ? event.target.value : value))} placeholder={`Option ${index + 1}`}/>{pollOptions.length > 2 && <button type="button" aria-label={`Remove choice ${index + 1}`} onClick={() => setPollOptions(prev => prev.filter((_, i) => i !== index))}><X size={16}/></button>}</div>)}{pollOptions.length < 4 && <button type="button" className="pm-compose-add-option" onClick={() => setPollOptions(prev => [...prev, ''])}>+ Add option</button>}</div>}
                {editing && topic === 'Poll' && !!editPost?.poll_options?.length && <div className="pm-compose-poll-options"><strong>Poll choices</strong><ul>{editPost.poll_options.map(option => <li key={option.id}>{option.label}</li>)}</ul><small>Choices stay unchanged to preserve existing votes.</small></div>}
                {editing && <details className="pm-compose-metadata"><summary>Title and topic</summary><label htmlFor="pm-compose-title-field">Title (optional)</label><input id="pm-compose-title-field" value={title} maxLength={120} onChange={e=>setTitle(e.target.value)}/>
                    <label htmlFor="pm-compose-category-field">Topic</label><PMDropdown id="pm-compose-category-field" value={growthTopic || '__none'} onValueChange={value=>setGrowthTopic(value==='__none'?'':value)} options={[{value:'__none',label:'No topic'}, ...Array.from(new Set([...(editPost?.tags ?? []), ...availableTopics])).map(value=>({value,label:value}))]} placeholder="Choose a topic"/>
                    {editPost?.topic !== 'Poll' && <><label htmlFor="pm-compose-format-field">Post type</label><PMDropdown id="pm-compose-format-field" placeholder="Post type" value={topic} onValueChange={setTopic} options={Array.from(new Set([topic,...availableFormats,...postComposerTypes.map(t=>t.value)])).filter(value=>value!=='Poll').map(value=>({value,label:value}))}/></>}
                </details>}
                {<div className="pm-compose-types"><span>Post type</span>{postComposerTypes.map(option => <button key={option.value} type="button" className={typeSelection === option.value ? 'is-selected' : ''} aria-pressed={typeSelection === option.value} disabled={busy || (editing && (editPost?.topic === 'Poll' || option.value === 'Poll'))} onClick={() => { if (typeSelection !== option.value) setTopic(option.value); }}>{option.editorLabel}</button>)}</div>}
                {error && <p className="pm-post-action-error pm-compose-error" role="alert">{error}</p>}
                </div>
                <div className="pm-compose-footer"><span>{characterCount} / {characterLimit}</span><button className="pm-button" type="submit" disabled={!canSubmit}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Post'}</button></div>
            </form>
        </DialogContent>
    </Dialog>;
}
