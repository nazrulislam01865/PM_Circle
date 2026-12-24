import { Head, Link, usePage } from '@inertiajs/react';
import { MemberDashboardLayout } from '@/layouts/pm/MemberDashboardLayout';
import { PmpPublicSampleStudy } from '@/components/exam/PmpPublicSections';
import type { Thresholds } from '@/components/exam/PmpExamResultReport';
import type { ExamQuestion } from '@/components/exam/ExamShared';
import type { PmpPublicContent } from '@/types/pmp-public';
import type { DashboardShellData } from '@/types/dashboard';
import { applicationUrl } from '@/lib/application-url';

export default function MemberSample({ content, sampleQuestion, sampleQuestions, sampleDurationSeconds, readinessThresholds }: { content: PmpPublicContent; sampleQuestion: ExamQuestion | null; sampleQuestions: ExamQuestion[]; sampleDurationSeconds: number; readinessThresholds: Thresholds }) {
    const { memberShell } = usePage<{ memberShell: DashboardShellData }>().props;
    return <MemberDashboardLayout dashboard={memberShell}><Head title="PMP sample practice"/><div className="pm-pmp-public-page"><div className="pm-pmp-public-container"><h1>PMP sample practice</h1>{content.sections.sample ? <PmpPublicSampleStudy sample={content.sample} ai={null} sampleQuestion={sampleQuestion} sampleQuestions={sampleQuestions} sampleDurationSeconds={sampleDurationSeconds} readinessThresholds={readinessThresholds}/> : <section className="pm-card"><div className="pm-card-body">Sample questions are not available at the moment.</div></section>}<Link href={applicationUrl('/membership?view=usage')} className="pm-button pm-button-outline">Plan &amp; usage</Link></div></div></MemberDashboardLayout>;
}
