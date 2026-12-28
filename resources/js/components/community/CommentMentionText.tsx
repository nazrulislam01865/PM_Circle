import { COMMENT_IMAGE, commentImageUrl } from '@/lib/comment-images';
import { mentionParts, type CommentMention } from './commentMentions';

export function CommentMentionText({ body, mentions }: { body: string; mentions?: CommentMention[] | null }) {
    const images = Array.from(body.matchAll(COMMENT_IMAGE), match => match[1]);
    // Markers are appended after the text, so removing them leaves mention positions untouched.
    const text = images.length ? body.replace(COMMENT_IMAGE, '').trimEnd() : body;
    return <>{mentionParts(text, mentions ?? []).map((part, index) => part.mention
        ? <strong className="pm-comment-mention-text" key={index}>{part.text}</strong>
        : part.text)}
        {images.map(name => <a key={name} className="pm-comment-inline-image" href={commentImageUrl(name)} target="_blank" rel="noopener"><img src={commentImageUrl(name)} alt="Comment attachment" loading="lazy"/></a>)}</>;
}
