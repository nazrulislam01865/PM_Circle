import { Link } from '@inertiajs/react';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { canSeeRequestAllowances, requestAllowanceDestination } from './workspace-navigation';

/** Member policy is separate from the editorial team's service budgets. */
export function RequestAllowanceShortcut({ note }: { note?: string }) {
    const { can } = useAdminAccess();
    if (!canSeeRequestAllowances(can)) return null;
    return <p className="pm-admin-hint">
        <Link className="pm-admin-button pm-admin-button-quiet" href={applicationUrl(requestAllowanceDestination.href)}>
            {requestAllowanceDestination.title}
        </Link>{note && <> {note}</>}
    </p>;
}
