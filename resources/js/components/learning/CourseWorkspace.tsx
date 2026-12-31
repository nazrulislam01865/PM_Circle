import { useApplicationPage as usePage } from '@/hooks/use-application-page';
import { LockKeyhole } from 'lucide-react';
import { MemberAccessLink } from '@/components/dashboard/MemberAccessLink';
import { applicationUrl } from '@/lib/application-url';
import { CourseCoverImage } from './CourseCoverImage';
import { CourseCardSocial } from './CourseCardSocial';
import { CourseSavedMarker } from './CourseSavedMarker';
import { LegacyPageHeading } from '@/components/pm/PublicPageBanner';
import { Link } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { PublicLayout } from '@/layouts/pm/PublicLayout';
import { courseLearningRoot, courseLessonHref, type EnrolledCourse, type CourseCertificate, type ProgressReasonData } from '@/types/learning';
import { ProgressReason } from './CourseUpdates';

export function CourseWorkspace({ title, description, children, lesson = false, lessonCourse }: { title: string; description: string; children: ReactNode; lesson?: boolean; lessonCourse?: {title:string;href:string} }) {
    const page = usePage<{ memberShell?: unknown }>();
    const root = page.props.memberShell ? '/dashboard/learning' : courseLearningRoot(page.url);
    return <PublicLayout active="/learning" guideLayout banner={{title, description, parents: lesson ? [{label: 'My Learning', href: `${root}/my-learning`}, ...(lessonCourse ? [{label: lessonCourse.title,href:lessonCourse.href}] : [])] : [{label: 'Learn & Practice', href: root}], currentLabel: lesson && !lessonCourse ? 'Lesson' : title}}>
        <div className="pm-learn-v3 pm-course-workspace"><div className="pm-learn-v3-wrap">
            <LegacyPageHeading><header className={`pm-course-workspace-heading${lesson ? ' is-lesson-heading' : ''}`}>
                <nav className="pm-learn-v3-crumb" aria-label="Breadcrumb">{lesson ? <><Link href={applicationUrl(`${root}/my-learning`)}>My Learning</Link><span>/</span><span aria-current="page">{lessonCourse?.title ?? 'Lesson'}</span></> : <><Link href={applicationUrl(root.startsWith('/dashboard') ? '/dashboard' : '/')}>Home</Link><span>/</span><Link href={applicationUrl(root)}>Learn &amp; Practice</Link><span>/</span><span aria-current="page">{title}</span></>}</nav>
                <h1 className={lesson ? 'is-lesson-title' : undefined}>{title}</h1><p>{description}</p>
            </header></LegacyPageHeading>
            {children}
        </div></div>
    </PublicLayout>;
}

export function CourseProgress({ completed, total, percent, reason, lesson = false }: { completed: number; total: number; percent: number; reason?: ProgressReasonData | null; lesson?: boolean }) {
    return <div className="pm-course-workspace-progress"><div>{lesson ? <span>{completed} of {total} lessons complete</span> : <><strong>{percent}% complete</strong><span>{completed} of {total} lessons</span></>}</div><progress className="pm-progress" value={percent} max={100} aria-label="Course completion"/><ProgressReason reason={reason}/></div>;
}

export function CourseWorkspacePanel({ children, className = '' }: { children: ReactNode; className?: string }) {
    return <section className={`pm-course-workspace-panel ${className}`}>{children}</section>;
}

export function CourseWorkspaceEmpty({ isMember, title, description }: { isMember: boolean; title: string; description: string }) {
    const authenticated = Boolean(usePage<{ auth?: { user?: unknown } }>().props.auth?.user);
    return <CourseWorkspacePanel className="pm-course-workspace-empty"><h2>{title}</h2><p>{description}</p><div className="pm-course-workspace-actions">{isMember ? <MemberAccessLink href="/dashboard/learning" label="Browse courses" className="pm-guide-button">Browse courses</MemberAccessLink> : <><Link href={applicationUrl(authenticated ? '/join/step/2' : '/login')} className="pm-guide-button">{authenticated ? 'Finish joining' : 'Sign in'}</Link>{!authenticated && <Link href={applicationUrl("/register")} className="pm-guide-button is-outline">Join the community</Link>}<Link href={applicationUrl("/learning")} className="pm-guide-button is-outline">Browse courses</Link></>}</div></CourseWorkspacePanel>;
}

export function EnrolledCourseCard({ course, root }: { course: EnrolledCourse; root: string }) {
    const completed = course.total > 0 && course.completed === course.total;
    const detail = `${root}/courses/${encodeURIComponent(course.slug)}`;
    return <article className="pm-learn-v3-course pm-course-enrolled-card">
        {course.saved && <CourseSavedMarker title={course.title} />}
        <Link href={applicationUrl(detail)} className="pm-learn-v3-course-image" aria-label={`View ${course.title}`}><CourseCoverImage src={course.coverUrl}/></Link>
        <div className="pm-learn-v3-course-body"><span className="pm-learn-v3-meta">{course.category}</span><h3><Link href={applicationUrl(detail)}>{course.title}</Link></h3>
            <CourseProgress {...course}/>
            <CourseCardSocial slug={course.slug} title={course.title} recommendCount={course.recommendCount}/>
            <div className="pm-course-workspace-actions">{!course.eligible ? <Link href={applicationUrl("/membership")} className="pm-guide-button"><LockKeyhole size={16} aria-hidden="true"/> Membership access required</Link> : course.total > 0 ? <Link href={applicationUrl(courseLessonHref(root, course.slug, course.next))} className="pm-guide-button">{completed ? 'Review course' : 'Continue learning'}</Link> : null}
                <Link href={applicationUrl(detail)} className="pm-guide-button is-outline">Course details</Link>{course.certificate && <MemberAccessLink href={`${root}/certificates/${course.certificate}`} label="Certificate" className="pm-guide-button is-outline">Certificate</MemberAccessLink>}
            </div>
        </div>
    </article>;
}

export function CertificateCard({ certificate, root }: { certificate: CourseCertificate; root: string }) {
    const href = `${root}/certificates/${certificate.reference}`;
    return <CourseWorkspacePanel className="pm-course-certificate-card"><span className="pm-learn-v3-pill is-free">Certificate earned</span><h2>{certificate.courseTitle}</h2><p>Issued {certificate.issuedAt}</p><div className="pm-course-workspace-actions"><Link className="pm-guide-button" href={applicationUrl(href)}>View certificate</Link><a className="pm-guide-button" href={applicationUrl(`${href}?print=1`)} target="_blank" rel="noopener noreferrer">Download PDF</a></div></CourseWorkspacePanel>;
}
