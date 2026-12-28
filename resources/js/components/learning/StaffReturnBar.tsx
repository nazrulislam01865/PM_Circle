import { CourseLink } from './CoursePrototype';

/** Shown only to course staff on the learner pages: which view this is, and the way back to the course in administration. */
export function StaffReturnBar({ href }: { href?: string | null }) {
    if (!href) return null;
    return (
        <div className="co-preview-bar co-staff-return" role="region" aria-label="Staff view">
            <div><strong>You are in the learner's view</strong><p>Only staff see this bar.</p></div>
            <CourseLink to={href} kind="btn">← Back to course admin</CourseLink>
        </div>
    );
}
