import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { Head } from '@inertiajs/react';
import { useEffect } from 'react';
import { CourseLink, CourseSurface } from '@/components/learning/CoursePrototype';
import { courseLearningRoot, type CourseCertificate } from '@/types/learning';

export default function CertificateShow({certificate,print,reviewSlug}:{certificate:CourseCertificate;print:boolean;reviewSlug?:string|null}) {
    const root=courseLearningRoot(usePage().url);
    useEffect(()=>{if(!print)return;let active=true;void document.fonts.ready.then(()=>{if(active)window.print()});return()=>{active=false}},[print]);
    return <CourseSurface><Head title={'Certificate · '+certificate.courseTitle}/><div className="co-cert-page"><CourseLink to={root+'/my-learning?view=done'}>Back to completed courses</CourseLink><h1>Your course certificate</h1><article className="co-cert-print" aria-label="Course completion certificate"><div className="co-cert-brand">PM<i>waypoint</i></div><p>Certificate of completion</p><h2>{certificate.memberName}</h2><p>has completed</p><h3>{certificate.courseTitle}</h3><p>Issued {certificate.issuedAt} · {certificate.reference}</p><p className="small">PMwaypoint course completion · Not a professional credential</p></article><div className="rb-actions"><button type="button" className="btn" onClick={()=>window.print()}>Download / Save as PDF</button><CourseLink to={reviewSlug?root+'/courses/'+encodeURIComponent(reviewSlug):root+'/my-learning?view=done'} kind="btn outline">{reviewSlug?'Review course':'Review completed courses'}</CourseLink></div></div></CourseSurface>;
}
