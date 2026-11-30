import type { RequestToJoin } from '@/components/home/HomeEngagement';
import { PostComposerCard } from './PostComposerCard';
import type { PostComposerTopic } from './postComposerTypes';

const joinActions: Record<PostComposerTopic, string> = {
    'From my project': 'share a post',
    'Ask the community': 'ask a question',
    Poll: 'create a poll',
};

/** Same composer as member Home; only the action differs for guests. */
export function GuestDiscussionComposer({ onJoin, label }: {
    onJoin: RequestToJoin;
    label?: string;
}) {
    // Keep custom homepage copy, but replace the old default with the shared prompt.
    const prompt = label?.trim() && label.trim() !== 'Start a discussion' ? label.trim() : undefined;

    return <PostComposerCard
        avatar={<span className="pm-avatar pm-post-composer-guest-avatar" aria-hidden="true">PM</span>}
        prompt={prompt}
        onCompose={topic => onJoin(joinActions[topic])}
    />;
}
