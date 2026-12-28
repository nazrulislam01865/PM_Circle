import type directoryCopy from '@/data/member-directory.json';
import { SocialShareDialog } from '@/components/pm/SocialShareDialog';

type Props = {
    href: string;
    copy: typeof directoryCopy.profileDialogs;
    close: () => void;
};

// href is the public member route, never the current edit/preview URL.
export function ProfileShareDialog({href, copy, close}: Props) {
    return <SocialShareDialog href={href} title={copy.share} open onOpenChange={open => { if (!open) close(); }}/>;
}
