import { applicationUrl } from '@/lib/application-url';
/** The surrounding card owns the cover dimensions, even without an image. */
export function CourseCoverImage({src,lazy=true}:{src?:string|null;lazy?:boolean}) {
    if (!src) return null;
    return <img key={src} className="pm-course-cover-image" src={applicationUrl(src)} alt="" loading={lazy?'lazy':undefined} decoding="async" onError={event=>{event.currentTarget.hidden=true;}}/>;
}
