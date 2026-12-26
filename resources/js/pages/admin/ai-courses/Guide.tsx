import { AcsPage } from '@/components/admin/ai-courses/AcsPage';
import { AcsCard } from '@/components/admin/ai-courses/AcsPrimitives';
import { acsPaths } from '@/components/admin/ai-courses/routes';

const sections = [
    [
        'Design the authoring flow',
        'Keep Brief, Outline & lessons, and Review & publish separate. On mobile, open one lesson at a time. Label AI-generated content as a draft, show a learner-style preview, and explicitly warn when edits invalidate approval.',
    ],
    [
        'Course data and access',
        'Store the versioned brief, observable outcomes, source references, and outline mode with every generation job. Keep an admin-authored plan unchanged until the admin edits it. Split outline generation from lesson drafting; ask for source-backed claims and flag gaps instead of fabricating evidence. Use stable Course, CourseVersion, Section and Lesson IDs plus versioned ReadingBlock, Practice, CueCard and Quiz schemas. Validate structured output and render allowlisted blocks, not raw HTML. Store entitlements server-side; ensure paid content is not delivered to unauthorized clients. Enrolments and certificates reference the course version.',
    ],
    [
        'AI connection and metering',
        'Run a server-side worker using the provider key held in the server vault. Keep routing, usage limits and the kill switch server-side. Reserve capacity before enqueuing a versioned job and reconcile real provider usage after it finishes. Retry only transient failures with the same job ID. Never log a key or learner data. Course features stay off until an Admin enables them in AI Setup.',
    ],
    [
        'Review and release policy',
        'Separate Author, Reviewer and Publisher permissions on the server. Check objectives, citations for real statistics, worked examples, diagrams, quiz answer keys, accessible formatting and plan access. Record the review against a version or revision digest. Publish one immutable snapshot atomically; never publish directly from a generation job. Keep previous versions for active learners and support rollback without deleting progress.',
    ],
] as const;

/** Course implementation guide. */
export default function Guide() {
    return (
        <AcsPage title="Course implementation guide" active={acsPaths.guide}>
            <div className="pm-acs-stack">
                {sections.map(([title, text]) => (
                    <AcsCard key={title} title={title}>
                        <p>{text}</p>
                    </AcsCard>
                ))}
            </div>
        </AcsPage>
    );
}
