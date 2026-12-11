import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import { ArrowRight, Bookmark, Share2 } from 'lucide-react';
import { useIsMobile } from '@/hooks/use-mobile';
import { EngagementOverflowMenu } from './EngagementOverflowMenu';
import type { PostSecondaryActions } from './usePostSecondaryActions';

/** The original mobileOnly menu has only these three actions. Keep the same shared state and handlers. */
export function PostPreviewMobileMenu({ secondary, readHref, authorName }: {
    secondary: PostSecondaryActions; readHref: string; authorName: string;
}) {
    const isMobile = useIsMobile();
    if (!isMobile) return null;
    return <EngagementOverflowMenu mobileItems label={`More options for post by ${authorName}`} actions={[
        { label: secondary.copied ? 'Copied' : 'Share', icon: <Share2 size={17}/>, onSelect: () => { void secondary.share(); } },
        { label: secondary.saved ? 'Saved' : 'Save', icon: <Bookmark size={17}/>, disabled: secondary.saveBusy, onSelect: () => { void secondary.toggleSave(); } },
        { label: 'Read discussion', icon: <ArrowRight size={17}/>, onSelect: () => router.visit(applicationUrl(readHref)) },
    ]}/>;
}
