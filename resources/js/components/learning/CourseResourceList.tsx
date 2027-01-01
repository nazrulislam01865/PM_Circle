import { plainFormattedText } from '@/components/learning/readingFormattingRanges';
import { applicationUrl } from '@/lib/application-url';
import { LockKeyhole } from 'lucide-react';
import type { CourseResourceData } from '@/types/learning';

/** Course and lesson views share the same resource rows and guarded download URLs. */
export function CourseResourceList({ courseSlug, resources, canRead }: {courseSlug:string; resources:CourseResourceData[]; canRead:boolean}) {
    if (!resources.length) return null;
    return <div className="pm-course-resource-list">{resources.map(resource => <article key={resource.id} className="pm-course-resource-item">
            <div><strong>{resource.title}</strong><span>{resource.section}{resource.lessonTitle ? ` · ${resource.lessonTitle}` : ''}{resource.description ? ` · ${plainFormattedText(resource.description)}` : ''}</span></div>
            {canRead ? <a href={applicationUrl(`/learning/courses/${encodeURIComponent(courseSlug)}/resources/${resource.id}`)} className="pm-guide-button is-outline" target="_blank" rel="noopener noreferrer">{resource.kind === 'file' ? 'Download' : resource.kind === 'reference' ? 'Open reference' : 'Open resource'}</a> : <span className="pm-course-resource-locked"><LockKeyhole size={15} aria-hidden="true"/> Enroll to access</span>}
        </article>)}</div>;
}
