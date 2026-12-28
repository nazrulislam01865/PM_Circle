import { usePage } from '@inertiajs/react';
import { ImageIcon, LoaderCircle, Smile, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { COMMENT_IMAGE, COMMENT_IMAGE_TYPES, commentImageUrl, uploadCommentImage } from '@/lib/comment-images';

export const commentEmojis = ['🙂', '😊', '❤️', '👍', '👏', '🙌', '🎉', '🤝', '💡', '🚀', '😮', '😢'];

/** The part of a comment the writer types; image markers are shown as previews instead. */
export const commentText = (body: string) => body.replace(COMMENT_IMAGE, '').replace(/\n$/, '');
const markers = (body: string) => body.match(COMMENT_IMAGE) ?? [];
export const withCommentText = (body: string, text: string) => [text, ...markers(body)].filter(Boolean).join('\n');

/** Emoji and image controls for comment fields whose form owns a plain text body. */
export function CommentAttachments({ body, onChange, disabled = false }: { body: string; onChange: (body: string) => void; disabled?: boolean }) {
    const signedIn = Boolean(usePage<{ auth?: { user?: object | null } }>().props.auth?.user);
    const [emojiOpen, setEmojiOpen] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');
    const input = useRef<HTMLInputElement>(null);
    const latest = useRef(body);
    latest.current = body;
    const image = markers(body)[0]?.slice(8, -2);
    const attach = async (file?: File) => {
        if (!file) return;
        setUploading(true); setError('');
        try {
            const marker = await uploadCommentImage(file);
            onChange([commentText(latest.current), marker].filter(Boolean).join('\n'));
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : 'Unable to upload the image.');
        } finally { setUploading(false); }
    };
    return <div className="pm-comment-attachments">
        <div className="pm-comment-attachments-bar">
            <button type="button" title="Insert emoji" aria-label="Insert emoji" aria-expanded={emojiOpen} disabled={disabled} onClick={() => setEmojiOpen(value => !value)}><Smile size={20} aria-hidden="true"/></button>
            {signedIn && <button type="button" title="Attach an image, up to 5 MB" aria-label="Attach an image" disabled={disabled || uploading} onClick={() => input.current?.click()}>
                {uploading ? <LoaderCircle size={20} className="animate-spin" aria-hidden="true"/> : <ImageIcon size={20} aria-hidden="true"/>}</button>}
            {signedIn && <small>Image up to 5 MB</small>}
            <input ref={input} type="file" hidden accept={COMMENT_IMAGE_TYPES.join(',')} onChange={event => { void attach(event.target.files?.[0]); event.target.value = ''; }}/>
        </div>
        {emojiOpen && <div className="pm-comment-attachments-emoji" role="group" aria-label="Choose an emoji">
            {commentEmojis.map(emoji => <button key={emoji} type="button" aria-label={`Insert ${emoji}`} disabled={disabled}
                onClick={() => { onChange(withCommentText(body, commentText(body) + emoji)); setEmojiOpen(false); }}>{emoji}</button>)}
        </div>}
        {image && <div className="pm-comment-attachments-preview"><img src={commentImageUrl(image)} alt="Selected attachment preview"/>
            <button type="button" aria-label="Remove attached image" title="Remove attached image" disabled={disabled} onClick={() => onChange(commentText(body))}><X size={16} aria-hidden="true"/></button></div>}
        {error && <p role="alert">{error}</p>}
    </div>;
}
