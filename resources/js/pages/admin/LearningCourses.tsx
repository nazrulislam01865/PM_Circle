import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { LinkedPagination } from '@/components/pm/Pagination';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { BookOpen, CheckCircle2, Clock3, Eye, EyeOff, Pencil, Plus, Search, Upload, Ellipsis, Trash2, Sparkles, Star, Archive, ArchiveRestore, GitCompare, History } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { DeleteContentDialog } from '@/components/pm/DeleteContentDialog';
import { CourseInUseDialog } from '@/components/admin/learning/CourseInUseDialog';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { AdminLayout } from '@/layouts/admin/AdminLayout';

type CourseRow = {
    id: number; slug: string; title: string; summary: string; category: string | null;
    level: string; minutes: number; accessTier: 'free' | 'paid' | 'pro' | null;
    thumbnail: number; coverUrl: string | null; isPublished: boolean; hasUnpublishedChanges?: boolean; isArchived: boolean; aiEditHref: string | null; enrolledCount: number; owned: boolean; updatedAt: string;
};
type Pagination = {
    data: CourseRow[]; total: number; from: number | null; to: number | null;
    links: { url: string | null; label: string; active: boolean }[];
};
type Props = {
    courses: Pagination;
    filters: { search: string; status: string };
    stats: { total: number; published: number };
    canArchive: boolean;
};

export default function LearningCourses({ courses, filters, stats, canArchive }: Props) {
    const { can } = useAdminAccess();
    const create = can('courses.create');
    const upload = can('courses.upload');
    const edit = (course:CourseRow) => (can('courses.edit_all') || (can('courses.edit_own') && course.owned));
    const publish = can('courses.publish');
    const remove = can('courses.delete');
    const reviews = can('courses.manage');
    const [search, setSearch] = useState(filters.search);
    const [status, setStatus] = useState(filters.status);
    const [changing, setChanging] = useState<number | null>(null);
    const [deleting, setDeleting] = useState<CourseRow | null>(null);
    const [inUse, setInUse] = useState<CourseRow | null>(null);
    const [actionError, setActionError] = useState('');
    const { flash } = usePage<{ flash?: { status?: string } }>().props;
    const applyFilters = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        router.get(applicationUrl('/admin/learning/courses'), { search, status }, { preserveScroll: true, preserveState: true });
    };
    const toggle = (course: CourseRow) => {
        if (changing !== null) return;
        setChanging(course.id); setActionError('');
        router.patch(applicationUrl(`/admin/learning/courses/${course.id}/publish`), {}, {
            preserveScroll: true,
            onError: errors => setActionError(Object.values(errors)[0] ?? 'Could not update the course.'),
            onFinish: () => setChanging(null),
        });
    };

    const archive = (course: CourseRow) => {
        if (changing !== null) return;
        setChanging(course.id); setActionError('');
        router.patch(applicationUrl(`/admin/learning/courses/${course.id}/archive`), {}, {
            preserveScroll: true,
            onError: errors => setActionError(Object.values(errors)[0] ?? 'Could not update the course.'),
            onFinish: () => setChanging(null),
        });
    };

    return <AdminLayout active="/admin/learning/courses" title="Course library" breadcrumb={['PMwaypoint','Administration','Courses','Course library']} subtitle="Create and manage the courses shown in Learn & Practice.">
        <Head title="Course library | PMwaypoint Admin" />
        {flash?.status && <p className="pm-admin-notice pm-admin-notice-success" role="status"><CheckCircle2 size={17}/>{flash.status}</p>}
        {actionError && <p className="pm-admin-notice pm-admin-notice-error" role="alert">{actionError}</p>}
        <section className="pm-course-admin-summary" aria-label="Course overview">
            <div className="pm-admin-panel pm-course-admin-stat"><span>Total courses</span><strong>{stats.total}</strong></div>
            <div className="pm-admin-panel pm-course-admin-stat"><span>Published</span><strong>{stats.published}</strong></div>
            <div className="pm-admin-panel pm-course-admin-stat"><span>Drafts</span><strong>{stats.total - stats.published}</strong></div>
        </section>
        <section className="pm-admin-panel pm-course-admin-panel" aria-labelledby="course-bank-title">
            <div className="pm-course-admin-heading">
                <div><h2 id="course-bank-title">All courses</h2><p>Published courses appear in the member library. Drafts remain private.</p></div>
                <div className="pm-admin-editor-actions pm-course-library-actions">{can('courses.manage') && <Link className="pm-admin-button pm-admin-button-quiet" href={applicationUrl("/admin/learning/courses/catalog-settings")}>Browse Courses settings</Link>}{upload && create && <Link className="pm-admin-button pm-admin-button-quiet" href={applicationUrl("/admin/learning/courses/import")}><Upload size={17} aria-hidden="true"/> Bulk import</Link>}{create && <Link className="pm-admin-button pm-admin-button-primary" href={applicationUrl("/admin/learning/courses/create")}><Plus size={17}/> Add course</Link>}</div>
            </div>
            <form className="pm-course-admin-filters" onSubmit={applyFilters} role="search">
                <label className="pm-admin-field"><span>Search courses</span><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Title, category or course link"/></label>
                <AdminChoice id="course-library-publication" label="Publication" value={status} options={[{value:'all',label:'All courses'},{value:'published',label:'Published'},{value:'draft',label:'Drafts'},{value:'archived',label:'Archived'}]} onChange={setStatus}/>
                <button type="submit" className="pm-admin-button pm-admin-button-quiet"><Search size={17}/> Filter</button>
                <button type="button" className="pm-admin-button" onClick={() => { setSearch(''); setStatus('all'); router.get(applicationUrl('/admin/learning/courses')); }}>Clear</button>
            </form>
            <div className="pm-course-admin-table-scroll">
                <table className="pm-course-admin-table">
                    <thead><tr><th scope="col">Course</th><th scope="col">Category / Level</th><th scope="col">Duration</th><th scope="col">Enrolled</th><th scope="col">Access</th><th scope="col">Status</th><th scope="col">Actions</th></tr></thead>
                    <tbody>{courses.data.map(course => <tr key={course.id}>
                        <td><div className="pm-course-admin-table-course">
                            {course.coverUrl && <img src={applicationUrl(course.coverUrl)} alt="" loading="lazy" decoding="async" onError={event=>event.currentTarget.hidden=true}/>}
                            <div><strong>{course.title}</strong><small>{course.slug}</small></div>
                        </div></td>
                        <td><span>{course.category ?? 'Not set'}</span><small>{course.level}</small></td>
                        <td><span className="pm-course-admin-duration"><Clock3 size={15}/>{course.minutes >= 60 ? `${Math.round(course.minutes / 6) / 10} h` : `${course.minutes} min`}</span></td>
                        <td>{course.enrolledCount.toLocaleString()}</td>
                        <td>{course.accessTier === null ? 'Not set' : course.accessTier === 'free' ? 'Free' : course.accessTier === 'pro' ? 'Pro' : 'Plus & Pro'}</td>
                        <td><span className={`pm-course-admin-status ${course.isPublished ? 'is-published' : ''}`}>{course.isArchived ? 'Archived' : course.isPublished ? 'Published' : 'Draft'}</span>{course.hasUnpublishedChanges && <small><Link href={applicationUrl(`/admin/learning/courses/${course.id}/update`)}>Unpublished changes</Link></small>}</td>
                        <td><DropdownMenu>
                            <DropdownMenuTrigger asChild><button type="button" className="pm-admin-button pm-admin-button-quiet pm-course-actions-trigger" disabled={changing !== null || deleting !== null} aria-label={`Actions for ${course.title}`}><Ellipsis size={20}/></button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="pm-course-actions-menu">
                                {course.aiEditHref && <DropdownMenuItem asChild><Link href={applicationUrl(course.aiEditHref)}><Sparkles/> Edit lessons in AI workspace</Link></DropdownMenuItem>}
                                {edit(course) && (!course.isPublished || publish) && <DropdownMenuItem asChild><Link href={applicationUrl(`/admin/learning/courses/${course.id}/edit`)}><Pencil/> {course.aiEditHref ? 'Edit library details' : 'Edit'}</Link></DropdownMenuItem>}

                                {course.hasUnpublishedChanges && <DropdownMenuItem asChild><Link href={applicationUrl(`/admin/learning/courses/${course.id}/update`)}><GitCompare/> Review and publish changes</Link></DropdownMenuItem>}
                                <DropdownMenuItem asChild><Link href={applicationUrl(`/admin/learning/courses/${course.id}/history`)}><History/> History</Link></DropdownMenuItem>
                                {reviews && <DropdownMenuItem asChild><Link href={applicationUrl(`/admin/learning/courses/${course.id}/reviews`)}><Star/> Reviews</Link></DropdownMenuItem>}
                                {course.isPublished && <DropdownMenuItem asChild><Link href={applicationUrl(`/learning/courses/${encodeURIComponent(course.slug)}`)}><Eye/> View course</Link></DropdownMenuItem>}
                                {publish && <DropdownMenuItem disabled={!course.isPublished && (course.category === null || course.accessTier === null)} onSelect={() => toggle(course)}>{course.isPublished ? <EyeOff/> : <Eye/>}{course.isPublished ? 'Unpublish' : course.category === null || course.accessTier === null ? 'Publish (set category and access first)' : 'Publish'}</DropdownMenuItem>}
                                {remove && <><DropdownMenuSeparator/>
                                {canArchive && (course.isArchived || course.enrolledCount > 0) && <DropdownMenuItem onSelect={() => archive(course)}>{course.isArchived ? <ArchiveRestore/> : <Archive/>}{course.isArchived ? 'Restore course' : 'Archive course'}</DropdownMenuItem>}
                                <DropdownMenuItem variant="destructive" className={course.enrolledCount ? 'is-unavailable' : undefined} aria-disabled={course.enrolledCount > 0 || undefined} onSelect={() => course.enrolledCount ? setInUse(course) : setDeleting(course)}><Trash2/> Delete course</DropdownMenuItem></>}
                            </DropdownMenuContent>
                        </DropdownMenu></td>
                    </tr>)}</tbody>
                </table>
                {courses.data.length === 0 && <p className="pm-course-admin-empty"><BookOpen size={22}/> No courses match your filters.</p>}
            </div>
            <div className="pm-course-admin-pagination">
                <span>{courses.total === 0 ? 'No courses' : `Showing ${courses.from}–${courses.to} of ${courses.total} courses`}</span>
                <LinkedPagination links={courses.links} label="Course table pages"/>
            </div>
        </section>
        {inUse && <CourseInUseDialog title={inUse.title} enrolled={inUse.enrolledCount} archived={inUse.isArchived} inLibrary actionLabel="Archive course"
            onAction={canArchive ? () => { archive(inUse); setInUse(null); } : undefined} onClose={() => setInUse(null)}/>}
        {deleting && <DeleteContentDialog open kind="course" endpoint={`/admin/learning/courses/${deleting.id}`}
            description={`${deleting.title} will be removed from the course library and unavailable to learners. Existing learner records and certificates will be retained.`}
            onClose={() => setDeleting(null)} onDeleted={() => router.get(applicationUrl('/admin/learning/courses'), filters, {preserveScroll: true, preserveState: true})}/>}
    </AdminLayout>;
}
