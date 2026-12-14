import type { ComponentProps } from 'react';
import { Avatar } from '@/components/pm/Avatar';

/** Shared text-only root discussion field; submission and validation belong to the caller. */
export function DiscussionResponseField({ avatarName, avatarSrc, ...props }: ComponentProps<'textarea'> & { avatarName: string; avatarSrc?: string | null }) {
    return <div className="pm-comment-compose pm-discussion-response"><Avatar name={avatarName} src={avatarSrc} size={40}/><div className="pm-discussion-response-field"><textarea {...props} className="pm-response-textarea"/></div></div>;
}
