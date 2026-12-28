import { AcsDraftRow, AcsLibraryRow, AcsReleaseList } from '@/components/admin/ai-courses/AcsCourseRows';
import { AcsFields, AcsForm, AcsInput, AcsSelect } from '@/components/admin/ai-courses/AcsField';
import { AcsConfirmDialog } from '@/components/admin/ai-courses/AcsConfirmDialog';
import { AcsPage } from '@/components/admin/ai-courses/AcsPage';
import { AcsActions, AcsButton, AcsCard, AcsHero, AcsLink, AcsNotice } from '@/components/admin/ai-courses/AcsPrimitives';
import { acsPaths } from '@/components/admin/ai-courses/routes';
import { DeleteContentDialog } from '@/components/pm/DeleteContentDialog';
import { LinkedPagination } from '@/components/pm/Pagination';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl, canonicalPath } from '@/lib/application-url';
import type { AcsIndexProps, CatalogueRowActions } from '@/types/ai-courses';
import { router, usePage } from '@inertiajs/react';
import { useState, type FormEvent } from 'react';

const statuses = [
    ['all','All statuses'], ['draft','Draft'], ['in_review','In review'],
    ['approved','Approved'], ['published','Published'], ['archived','Archived'],
].map(([value,label]) => ({ value, label }));
type Change = { title: string; action: string; url: string; description: string };

export default function Index({ permissions, drafts, builtIn, archived, draftCount, settings,
    filter, search = '', pagination, listPath = acsPaths.index, rowActions = {} }: AcsIndexProps) {
    const { can } = useAdminAccess();
    const { errors } = usePage().props;
    const [stage, setStage] = useState(filter);
    const [query, setQuery] = useState(search);
    const [change, setChange] = useState<Change | null>(null);
    const [deleting, setDeleting] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const apply = (event: FormEvent) => {
        event.preventDefault();
        router.get(applicationUrl(listPath), { ...(query.trim() && { search: query.trim() }), ...(stage !== 'all' && { stage }) }, { preserveScroll: true });
    };
    const submit = () => {
        if (!change || busy) return;
        setBusy(true);
        router.patch(applicationUrl(change.url), {}, { preserveScroll: true, onFinish: () => { setChange(null); setBusy(false); } });
    };
    const details = (row?: CatalogueRowActions) => row && <>{row.cover && <img src={row.cover} alt="" loading="lazy" width="84" height="48" className="pm-acs-inventory-cover"/>}
        {row.category && <div className="pm-acs-small">{row.category}</div>}</>;
    const actions = (title: string, row?: CatalogueRowActions) => !row ? null : <>
        {row.reviews && <AcsLink href={row.reviews}>Reviews</AcsLink>}
        {row.toggle && <AcsButton variant="outline" onClick={() => setChange({title, url:row.toggle!, action:row.toggleLabel,
            description: row.toggleLabel === 'Move to draft' ? 'Remove this course from the public catalogue.' : 'Make this course available to eligible members.'})}>{row.toggleLabel}</AcsButton>}
        {row.archive && <AcsButton variant="outline" onClick={() => setChange({title, url:row.archive!, action:'Archive', description:'Remove this course from new enrolments. Existing learners keep their access.'})}>Archive</AcsButton>}
        {row.restoreDraft && <AcsButton variant="outline" onClick={() => setChange({title,url:row.restoreDraft!,action:'Restore draft',description:'Return this course to authoring. This does not publish it.'})}>Restore draft</AcsButton>}
        {row.delete && <AcsButton onClick={() => setDeleting(row.delete)}>Delete course</AcsButton>}
    </>;
    return <AcsPage title="All Courses" active={canonicalPath(listPath)}>
        <AcsHero><h2>Course catalogue &amp; drafts</h2><p>Manage AI-authored and library courses together.</p>
            <AcsActions>
                {permissions.canCreate && draftCount < settings.maxDrafts && <AcsLink href={acsPaths.create} variant="primary">Create course by AI</AcsLink>}
                {can('courses.create') && <AcsLink href="/admin/learning/courses/create" variant="outline">Add course</AcsLink>}
                {can('courses.create') && can('courses.upload') && <AcsLink href="/admin/learning/courses/import">Bulk import</AcsLink>}
                {can('courses.manage') && <AcsLink href="/admin/learning/courses/catalog-settings">Browse Courses settings</AcsLink>}
                <AcsLink href={acsPaths.review}>Review Queue</AcsLink><AcsLink href={acsPaths.analytics}>Course Analytics</AcsLink>
            </AcsActions>
        </AcsHero>
        <AcsCard title="Find a course"><AcsForm onSubmit={apply}><AcsFields>
            <AcsInput type="search" label="Course title, category, topic or link" name="search" value={query} maxLength={120} onChange={e => setQuery(e.target.value)}/>
            <AcsSelect label="Status" name="stage" options={statuses} value={stage} onChange={e => setStage(e.target.value)}/>
        </AcsFields><AcsActions><AcsButton type="submit" variant="primary">Find courses</AcsButton>
            {(search || filter !== 'all' || query || stage !== 'all') && <AcsButton variant="outline" onClick={() => {
                setQuery(''); setStage('all'); router.get(applicationUrl(listPath), {}, { preserveScroll:true });
            }}>Clear filters</AcsButton>}
            {pagination && <span aria-live="polite">{pagination.total} {pagination.total === 1 ? 'course' : 'courses'}</span>}
        </AcsActions></AcsForm></AcsCard>
        {errors?.course && <p role="alert">{String(errors.course)}</p>}
        {drafts.map(d => { const row = rowActions['draft:'+d.id]; return <AcsDraftRow key={'draft:'+d.id} draft={d} permissions={permissions}
            archived={row?.archived} inactiveDraft={row?.draftArchived} detail={details(row)} actions={actions(d.title,row)}/>; })}
        {builtIn.map(c => { const row = rowActions['course:'+c.id]; return <AcsLibraryRow key={'course:'+c.id} course={c}
            archived={row?.archived} detail={details(row)} actions={actions(c.title,row)}/>; })}
        {!drafts.length && !builtIn.length && <AcsNotice>No courses match. Change the search or clear the filters.</AcsNotice>}
        {pagination && <LinkedPagination links={pagination.links} label="Course catalogue pages"/>}
        {filter === 'archived' && archived.length > 0 && <AcsReleaseList releases={archived} permissions={permissions} archivedOnly/>}
        <AcsConfirmDialog open={!!change} title={change ? change.action+': '+change.title : ''} confirmLabel={change?.action ?? 'Confirm'}
            busy={busy} onClose={() => { if (!busy) setChange(null); }} onConfirm={submit}><p>{change?.description}</p></AcsConfirmDialog>
        {deleting && <DeleteContentDialog open kind="course" endpoint={deleting} onClose={() => setDeleting(null)} onDeleted={() => {setDeleting(null);router.reload();}}/>}
    </AcsPage>;
}
