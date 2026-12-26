import { AcsReleaseList } from '@/components/admin/ai-courses/AcsCourseRows';
import { AcsPage } from '@/components/admin/ai-courses/AcsPage';
import { acsPaths } from '@/components/admin/ai-courses/routes';
import type { AcsReleasesProps } from '@/types/ai-courses';

/** Published & Versions: every release of every authored course. */
export default function Releases({ permissions, releases }: AcsReleasesProps) {
    return (
        <AcsPage title="Published & Versions" active={acsPaths.releases}>
            <AcsReleaseList releases={releases} permissions={permissions} />
        </AcsPage>
    );
}
