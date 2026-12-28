import { usePage } from '@inertiajs/react';
import { useState } from 'react';
import { DashboardAvatar } from '@/components/dashboard/DashboardAvatar';
import { PostComposerCard } from '@/components/community/PostComposerCard';
import { PostComposerDialog, type PostDraft } from '@/components/community/PostComposerDialog';
import type { PostComposerTopic } from '@/components/community/postComposerTypes';
import type { DashboardPlan } from '@/types/dashboard';

/** The card's quick choices open the matching Community post type. Sent to the server, so i18n-skip. */
const startingType: Record<PostComposerTopic, string> = { 'From my project': 'General Post', 'Ask the community': 'Question', Poll: 'Poll' };

/** Connect the shared composer card to the member identity and post editor. */
export function DashboardComposer({ name, plan, demo, blockedUntil = null, formats = [], topics = [], drafts = [] }: { drafts?: PostDraft[]; formats?: string[]; topics?: string[]; name: string; plan: DashboardPlan; demo: boolean; blockedUntil?: string | null }) {
    const blocked = Boolean(blockedUntil && new Date(blockedUntil).getTime() > Date.now());
    const { auth } = usePage<{ auth?: { user?: { avatar_path?: string | null } | null } }>().props;
    const [open, setOpen] = useState(false);
    const [topic, setTopic] = useState<PostComposerTopic>('From my project');
    const compose = (nextTopic: PostComposerTopic) => {
        setTopic(nextTopic);
        setOpen(true);
    };
    return <>
        <PostComposerCard
            avatar={<DashboardAvatar name={name} size={38} demo={demo} src={auth?.user?.avatar_path} />}
            selectedTopic={topic}
            disabled={blocked}
            onCompose={compose}
            showSend
        />
        <PostComposerDialog open={open && !blocked} onClose={() => setOpen(false)} plan={plan} initialType={startingType[topic]} formats={formats} topics={topics} drafts={drafts}/>
    </>;
}
