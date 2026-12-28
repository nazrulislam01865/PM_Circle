/** Public and dashboard feeds display the same authored post format. */
export const formatName = (value: string) => ['Questions', 'Ask the community'].includes(value) ? 'Question' : ['I learned', 'From my project'].includes(value) ? 'Experience' : value;

export function communityPostByline(post: {
    is_anonymous?: boolean;
    visibility?: string;
    published_at: string | null;
    author: { profile?: { role?: string | null } | null };
}) {
    const date = post.published_at ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(post.published_at)) : '';
    return [post.is_anonymous ? 'Identity hidden' : post.author.profile?.role, date, post.visibility === 'only_me' ? 'Only me' : ''].filter(Boolean).join(' · ');
}
