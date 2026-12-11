import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { applicationUrl } from '@/lib/application-url';
import { Head, Link } from '@inertiajs/react';
import { useEffect } from 'react';
import { BrandArtwork } from '@/components/pm/Brand';
import { CourseWorkspace } from '@/components/learning/CourseWorkspace';
import { courseLearningRoot, type CourseCertificate } from '@/types/learning';

function CertificateSheet({ certificate }: { certificate: CourseCertificate }) {
    return <article className="pm-course-certificate-sheet"><div className="pm-course-certificate-brand pm-brand"><BrandArtwork/></div><h1>Certificate of Completion</h1><p>This certifies that</p><h2>{certificate.memberName}</h2><p>has completed the course</p><h3>{certificate.courseTitle}</h3><p>Issued {certificate.issuedAt}</p><p className="pm-learn-v3-meta">Certificate reference: {certificate.reference}</p><p className="pm-learn-v3-meta">PMwaypoint course completion · Not a professional certification.</p></article>;
}
export default function CertificateShow({ certificate, print }: { certificate: CourseCertificate; print: boolean }) {
    const root = courseLearningRoot(usePage().url);
    useEffect(() => { if (!print) return; let active = true; void Promise.all([document.fonts.ready, ...Array.from(document.images, image => image.decode().catch(() => undefined))]).then(() => { if (active) window.print(); }); return () => { active = false; }; }, [print]);
    if (print) return <div className="pm-app pm-guide-public-shell pm-course-certificate-print"><Head title={`Certificate · ${certificate.courseTitle}`}/><div className="pm-course-print-actions"><button type="button" className="pm-guide-button" onClick={() => window.print()}>Print / Save as PDF</button><p>Choose Save as PDF in the print dialog.</p></div><CertificateSheet certificate={certificate}/></div>;
    return <CourseWorkspace title="Certificate" description={certificate.courseTitle}><Head title="Course certificate"/><div className="pm-course-workspace-actions"><Link href={applicationUrl(`${root}/certificates`)} className="pm-guide-button is-outline">Back to certificates</Link><a className="pm-guide-button" href={applicationUrl(`${root}/certificates/${certificate.reference}?print=1`)} target="_blank" rel="noopener noreferrer">Download PDF</a></div><CertificateSheet certificate={certificate}/></CourseWorkspace>;
}
