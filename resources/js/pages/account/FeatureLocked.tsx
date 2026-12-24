import { Head, Link, usePage } from '@inertiajs/react';
import { LockKeyhole } from 'lucide-react';
import { MemberDashboardLayout } from '@/layouts/pm/MemberDashboardLayout';
import { applicationUrl } from '@/lib/application-url';
import type { DashboardShellData } from '@/types/dashboard';

export default function FeatureLocked({ title, sampleAvailable, interviewResultsAvailable, unreleased }: { title: string; sampleAvailable?: boolean; interviewResultsAvailable?: boolean; unreleased?: boolean }) {
    const { memberShell } = usePage<{ memberShell: DashboardShellData }>().props;
    return <MemberDashboardLayout dashboard={memberShell}><Head title={title}/><section className="pm-card"><div className="pm-card-body"><h1 className="pm-card-title"><LockKeyhole aria-hidden="true"/> {title}</h1><p>{unreleased ? 'Coming soon. This simulator is not available yet.' : 'This feature is not included in your current membership.'}</p><div className="pm-course-workspace-actions mt-4">{!unreleased && <Link href={applicationUrl('/membership?view=usage')} className="pm-button">Plan &amp; usage</Link>}{sampleAvailable && <Link href={applicationUrl('/exams/pmp/sample')} className="pm-button pm-button-outline">Try sample</Link>}{interviewResultsAvailable && <Link href={applicationUrl('/interview-preparation/results')} className="pm-button pm-button-outline">Previous results</Link>}<Link href={applicationUrl('/dashboard')} className="pm-button pm-button-outline">Back to home</Link></div></div></section></MemberDashboardLayout>;
}
