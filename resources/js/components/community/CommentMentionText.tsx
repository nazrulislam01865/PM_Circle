import { mentionParts, type CommentMention } from './commentMentions';

export function CommentMentionText({ body, mentions }: { body: string; mentions?: CommentMention[] | null }) {
    return <>{mentionParts(body, mentions ?? []).map((part, index) => part.mention
        ? <strong className="pm-comment-mention-text" key={index}>{part.text}</strong>
        : part.text)}</>;
}
