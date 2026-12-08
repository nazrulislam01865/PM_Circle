export type MentionMatch = { start: number; end: number; query: string };

export function replyMention(name?: string): string {
    return name?.trim() ? `@${name.trim()} ` : '';
}

/** Continue an active multi-word name, or start at a newly typed @ (not an email). */
export function commentMentionAt(body: string, caret: number, previous?: MentionMatch | null): MentionMatch | null {
    const prefix = body.slice(0, caret);
    const match = /(?:^|\s)@([^\s@]{0,80})$/u.exec(prefix);
    if (match) return { start: caret - match[1].length - 1, end: caret, query: match[1] };
    if (previous && caret > previous.start && body[previous.start] === '@'
        && (previous.start === 0 || /\s/u.test(body[previous.start - 1]))) {
        const query = prefix.slice(previous.start + 1);
        if (/^[^@\r\n]{0,80}$/u.test(query)) return { start: previous.start, end: caret, query };
    }
    return null;
}

export function insertCommentMention(body: string, match: MentionMatch, name: string) {
    const label = replyMention(name);
    const suffix = body.slice(match.end);
    const separator = suffix.startsWith(' ') ? 1 : 0;
    return { body: body.slice(0, match.start) + label + suffix.slice(separator), caret: match.start + label.length };
}


export type CommentMention = { id: number; start: number; label: string };

/** Preserve identities only when the actual selected text survives an edit. */
export function updateCommentMentions(before: string, after: string, mentions: CommentMention[]): CommentMention[] {
    let prefix = 0;
    while (prefix < Math.min(before.length, after.length) && before[prefix] === after[prefix]) prefix++;
    let suffix = 0;
    while (suffix < Math.min(before.length, after.length) - prefix && before[before.length - suffix - 1] === after[after.length - suffix - 1]) suffix++;
    const delta = after.length - before.length;
    return mentions.flatMap(item => {
        const end = item.start + item.label.length;
        const start = end <= prefix ? item.start : item.start >= before.length - suffix ? item.start + delta : -1;
        if (start < 0 || after.slice(start, start + item.label.length) !== item.label) return [];
        if (start > 0 && !/\s/u.test(after[start - 1])) return [];
        if (/[\p{L}\p{N}_@]/u.test(after[start + item.label.length] ?? '')) return [];
        return [{ ...item, start }];
    });
}

export function mentionPayload(body: string, mentions: CommentMention[]) {
    const offset = body.length - body.trimStart().length;
    return mentions.map(({ id, start }) => ({ id, start: start - offset })).filter(item => item.start >= 0);
}

export function mentionParts(body: string, mentions: CommentMention[] = []) {
    const parts: { text: string; mention: boolean }[] = [];
    let cursor = 0;
    for (const item of [...mentions].sort((a, b) => a.start - b.start)) {
        if (item.start < cursor || body.slice(item.start, item.start + item.label.length) !== item.label) continue;
        parts.push({ text: body.slice(cursor, item.start), mention: false }, { text: item.label, mention: true });
        cursor = item.start + item.label.length;
    }
    parts.push({ text: body.slice(cursor), mention: false });
    return parts;
}
