import { ThumbsUp } from 'lucide-react';
import { CourseShareAction } from './CourseShareAction';

export function CourseCardSocial({ slug, title, recommendCount = 0 }: { slug: string; title: string; recommendCount?: number }) {
    return <div className="pm-course-card-social" aria-label="Course activity">
        <span className="pm-course-card-recommendations" aria-label={`${recommendCount} ${recommendCount === 1 ? 'recommendation' : 'recommendations'}`} role="img" title={`${recommendCount} ${recommendCount === 1 ? 'recommendation' : 'recommendations'}`}>
            <ThumbsUp size={19} aria-hidden="true"/><strong>{recommendCount.toLocaleString('en-US')}</strong>
        </span>
        <CourseShareAction slug={slug} title={title}/>
    </div>;
}
