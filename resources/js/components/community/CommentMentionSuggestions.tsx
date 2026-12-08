import { Avatar } from '@/components/pm/Avatar';

export type MentionMember = { id: number; name: string; avatar_path?: string | null };

export function CommentMentionSuggestions({ id, members, active, loading, error, onChoose, onActive }: {
    id: string;
    members: MentionMember[];
    active: number;
    loading: boolean;
    error: string;
    onChoose: (member: MentionMember) => void;
    onActive: (index: number) => void;
}) {
    return <div className="pm-comment-mentions">
        <div className="pm-comment-mentions-label">Mention someone you follow</div>
        <div id={id} role="listbox" aria-label="People you follow" aria-busy={loading}>
            {members.map((member, index) => <button key={member.id} id={`${id}-${index}`} type="button" role="option"
                aria-selected={active === index} tabIndex={-1} className="pm-comment-mention-option"
                onPointerDown={event => event.preventDefault()} onMouseDown={event => event.preventDefault()} onMouseEnter={() => onActive(index)} onClick={() => onChoose(member)}>
                <Avatar name={member.name} src={member.avatar_path} size={28}/><span>{member.name}</span>
            </button>)}
        </div>
        {(loading || error || members.length === 0) && <p role="status">{loading ? 'Loading…' : error || 'No matching people you follow.'}</p>}
    </div>;
}
