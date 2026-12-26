import { AcsDraftRow } from '@/components/admin/ai-courses/AcsCourseRows';
import { AcsPage } from '@/components/admin/ai-courses/AcsPage';
import {
    AcsCard,
    AcsNotice,
} from '@/components/admin/ai-courses/AcsPrimitives';
import { acsPaths } from '@/components/admin/ai-courses/routes';
import type { AcsReviewQueueProps } from '@/types/ai-courses';

/** Courses in review or approved and waiting for an Admin to publish. */
export default function ReviewQueue({
    permissions,
    drafts,
}: AcsReviewQueueProps) {
    return (
        <AcsPage title="Review Queue" active={acsPaths.review}>
            <AcsCard title="Course review queue">
                <p>
                    Only submitted courses appear here. Open a course to review
                    its lessons, or open publishing for an approved course to select
                    a catalogue category and publish its next version.
                </p>
            </AcsCard>
            {drafts.length ? (
                drafts.map((draft) => (
                    <AcsDraftRow
                        key={draft.id}
                        draft={draft}
                        permissions={permissions}
                    />
                ))
            ) : (
                <AcsNotice>
                    No courses are waiting for review or publication.
                </AcsNotice>
            )}
        </AcsPage>
    );
}
