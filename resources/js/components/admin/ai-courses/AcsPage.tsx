import { AdminLayout } from '@/layouts/admin/AdminLayout';
import type { ReactNode } from 'react';
import { AcsToastProvider } from './AcsToast';

type Props = {
    /** Shell H1, matching the prototype route label. */
    title: string;
    /** Logical path used by the admin sidebar to highlight the Courses item. */
    active: string;
    children: ReactNode;
};

/**
 * Admin shell (unchanged) with the AI course body scoped under `.pm-acs`,
 * so the body uses the prototype tokens instead of the admin blue theme.
 */
export function AcsPage({ title, active, children }: Props) {
    return (
        <AdminLayout
            title={title}
            active={active}
            breadcrumb={['PMwaypoint', 'Administration', 'Courses', title]}
        >
            <div className="pm-acs">
                <AcsToastProvider>{children}</AcsToastProvider>
            </div>
        </AdminLayout>
    );
}
