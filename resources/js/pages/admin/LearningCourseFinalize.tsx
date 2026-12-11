import { applicationUrl } from '@/lib/application-url';
import { Head, Link, router } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { useRef, useState } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { ImportSteps, ImportMetrics, ImportErrorNotice, importRequest, importRoot, type ImportErrors, type ImportStats } from '@/components/admin/learning/CourseImportWorkflow';

export default function LearningCourseFinalize({course,stats,revision}:{course:{id:number;title:string;summary:string;access:string};stats:ImportStats;revision:string}) {
    const [busy,setBusy]=useState(false);const [errors,setErrors]=useState<ImportErrors>({});const lock=useRef(false);
    async function publish(){if(lock.current)return;lock.current=true;setBusy(true);setErrors({});try{const result=await importRequest<{url:string}>(`${importRoot}/${course.id}/finalize`,{revision});router.visit(applicationUrl(result.url));}catch(error){setErrors(error as ImportErrors);lock.current=false;setBusy(false);}}
    return <AdminLayout active={importRoot} title="Finalize course" subtitle="Import a workbook, review the content and finalize your course." breadcrumb={['PMwaypoint','Administration','Courses','Bulk upload']} headingAction={<span className="pm-import-badge">Draft</span>}><Head title="Finalize course | PMwaypoint Admin"/><div className="pm-import-workflow"><ImportSteps step={4}/><section className="pm-admin-panel pm-import-stack"><div className="pm-import-heading"><h2>{course.title}</h2><span className="pm-import-badge">Draft</span></div><p>{course.summary}</p><ImportMetrics stats={stats}/><div className="pm-import-inline"><span className="pm-import-badge">Private</span><span className="pm-import-badge">{course.access==='free'?'Free':course.access==='pro'?'Pro':'Paid'}</span></div><div className="pm-admin-notice pm-admin-notice-success" role="status">Workbook and draft edits passed validation.</div><ImportErrorNotice errors={errors}/><div className="pm-import-actions"><Link className="pm-admin-button pm-admin-button-quiet" href={applicationUrl(`${importRoot}/${course.id}/review`)}><ArrowLeft size={16}/> Back to editor</Link><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={busy} onClick={publish}>{busy?'Publishing…':'Finalize & publish'}</button></div></section></div></AdminLayout>;
}
