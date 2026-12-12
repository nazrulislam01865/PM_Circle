import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { Head } from '@inertiajs/react';
import { CertificateCard, CourseWorkspace, CourseWorkspaceEmpty } from '@/components/learning/CourseWorkspace';
import { courseLearningRoot, type CourseCertificate } from '@/types/learning';

export default function Certificates({ certificates, isMember }: { certificates: CourseCertificate[]; isMember: boolean }) {
    const page = usePage();
    const root = isMember ? '/dashboard/learning' : courseLearningRoot(page.url);
    return <CourseWorkspace title="Certificates" description="View and download certificates for your completed courses."><Head title="Certificates"/>
        {certificates.length ? <div className="pm-course-workspace-grid">{certificates.map(certificate => <CertificateCard certificate={certificate} key={certificate.reference} root={root}/>)}</div> : <CourseWorkspaceEmpty isMember={isMember} title={isMember ? 'No certificates yet' : 'Sign in to view your certificates'} description={isMember ? 'Complete all lessons in a course that offers a completion certificate to earn one.' : 'Your earned certificates are private to your account.'}/>}
    </CourseWorkspace>;
}
