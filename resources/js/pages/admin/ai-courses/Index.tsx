import {
    AcsDraftRow,
    AcsLibraryRow,
    AcsReleaseList,
} from '@/components/admin/ai-courses/AcsCourseRows';
import {
    AcsFields,
    AcsForm,
    AcsSelect,
} from '@/components/admin/ai-courses/AcsField';
import { AcsPage } from '@/components/admin/ai-courses/AcsPage';
import {
    AcsActions,
    AcsButton,
    AcsCard,
    AcsHero,
    AcsLink,
    AcsNotice,
} from '@/components/admin/ai-courses/AcsPrimitives';
import { acsPaths } from '@/components/admin/ai-courses/routes';
import { applicationUrl } from '@/lib/application-url';
import { router } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';
import type { AcsIndexProps } from '@/types/ai-courses';

const filters = [
    { value: 'all', label: 'All' },
    { value: 'draft', label: 'Draft' },
    { value: 'in_review', label: 'In review' },
    { value: 'approved', label: 'Approved' },
    { value: 'published', label: 'Published' },
    { value: 'archived', label: 'Archived' },
];

/** All Courses: authoring drafts, built-in learner courses and archived versions. */
export default function Index({
    permissions,
    filter,
    drafts,
    builtIn,
    archived,
}: AcsIndexProps) {
    const current = filters.some((item) => item.value === filter)
        ? filter
        : 'all';
    const [stage, setStage] = useState(current);
    const canCreate = permissions.canCreate;
    const apply = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        router.get(
            applicationUrl(acsPaths.index),
            stage === 'all' ? {} : { stage },
            { preserveScroll: true },
        );
    };

    return (
        <AcsPage title="All Courses" active={acsPaths.index}>
            <AcsHero
                action={
                    canCreate && (
                        <AcsLink href={acsPaths.create} variant="primary">
                            + Create Course
                        </AcsLink>
                    )
                }
            >
                <h2>Course catalogue &amp; drafts</h2>
                <p>
                    Start a new course, resume your draft, or check a published
                    course. Summary counts show platform learner activity.
                </p>
            </AcsHero>
            <AcsCard title="Find a course">
                <AcsForm onSubmit={apply}>
                    <AcsFields>
                        <AcsSelect
                            label="Status"
                            name="stage"
                            options={filters}
                            value={stage}
                            onChange={(event) => setStage(event.target.value)}
                        />
                    </AcsFields>
                    <AcsActions>
                        <AcsLink href={acsPaths.review} variant="outline">
                            Review Queue
                        </AcsLink>
                        <AcsLink href={acsPaths.analytics} variant="outline">
                            Course Analytics
                        </AcsLink>
                        <AcsButton type="submit" variant="primary">
                            Filter courses
                        </AcsButton>
                    </AcsActions>
                </AcsForm>
            </AcsCard>
            {drafts.map((draft) => (
                <AcsDraftRow
                    key={`ai-${draft.id}`}
                    draft={draft}
                    permissions={permissions}
                    deletable
                />
            ))}
            {builtIn.map((course) => (
                <AcsLibraryRow
                    key={`library-${course.id}`}
                    course={course}
                    permissions={permissions}
                />
            ))}
            {!drafts.length && !builtIn.length && current !== 'archived' && (
                <AcsNotice>No courses match this filter.</AcsNotice>
            )}
            {current === 'archived' && (
                <AcsReleaseList
                    releases={archived}
                    permissions={permissions}
                    archivedOnly
                />
            )}
        </AcsPage>
    );
}
