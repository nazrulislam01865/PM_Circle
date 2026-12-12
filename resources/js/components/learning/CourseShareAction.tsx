import { Share2 } from 'lucide-react';
import { SocialShareDialog } from '@/components/pm/SocialShareDialog';
import { demoCourseHref } from '@/types/learning';

/** One public URL and share experience for every course surface. */
export function CourseShareAction({ slug, title }: { slug: string; title: string }) {
    return <div className="pm-course-share-action">
        <SocialShareDialog href={demoCourseHref(slug)} title={title} trigger={<button type="button" className="pm-home-action" aria-label="Share course" title="Share course"><Share2 size={19} aria-hidden="true"/></button>}/>
    </div>;
}
