import { Head, Link, router } from '@inertiajs/react';
import { ArrowDown, ArrowLeft, ArrowRight, FileSpreadsheet, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { ImportSteps, ImportMetrics, ImportErrorNotice, importRequest, importRoot, type ImportDraft, type ImportErrors, type ImportStats } from '@/components/admin/learning/CourseImportWorkflow';

type Validated = { token: string; filename: string; count: number; stats: ImportStats };
export default function LearningCourseImport({ dropdowns, drafts = [] }: { dropdowns: Record<string, {value:string;label:string}[]>; drafts?: ImportDraft[] }) {
    const [category, setCategory] = useState('');
    const [access, setAccess] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [validated, setValidated] = useState<Validated | null>(null);
    const [busy, setBusy] = useState(false);
    const [dragging, setDragging] = useState(false);
    const [errors, setErrors] = useState<ImportErrors>({});
    const input = useRef<HTMLInputElement>(null);
    const lock = useRef(false);
    async function validateWorkbook(next: File | null) {
        if (lock.current) return;
        setErrors({}); setValidated(null); setFile(next);
        if (!next || next.size === 0 || next.size > 5 * 1024 * 1024 || ! /\.(xlsx|json)$/i.test(next.name)) { setErrors({file:'Choose an Excel (.xlsx) or JSON file no larger than 5 MB.'}); return; }
        lock.current = true; setBusy(true);
        const form = new FormData();
        if (next) form.append('file', next);
        if (category) form.append('category', category);
        if (access) form.append('access_tier', access);
        try { setValidated(await importRequest<Validated>(`${importRoot}/validate`, form)); }
        catch (error) { setErrors(error as ImportErrors); }
        finally { lock.current = false; setBusy(false); }
    }
    async function createDraft() {
        if (!validated || lock.current) return;
        lock.current = true; setBusy(true); setErrors({});
        try { const result = await importRequest<{url:string}>(`${importRoot}/drafts`, {token:validated.token}); router.visit(result.url); }
        catch (error) { setErrors(error as ImportErrors); lock.current = false; setBusy(false); }
    }
    function reset() { setValidated(null); setFile(null); setErrors({}); if (input.current) input.current.value=''; }
    return <AdminLayout active={importRoot} title="Bulk upload course" subtitle="Import a workbook, review the content and finalize your course." breadcrumb={['PMwaypoint','Administration','Courses','Bulk upload']}>
        <Head title="Bulk upload course | PMwaypoint Admin"/>
        <div className="pm-import-workflow">
            <ImportSteps step={validated ? 2 : 1}/>
            {validated ? <section className="pm-admin-panel pm-import-stack">
                <div className="pm-import-heading"><h2>Workbook validation</h2><span className="pm-import-badge is-success">Validation passed</span></div>
                <div className="pm-import-file"><FileSpreadsheet size={18}/><span>{validated.filename}</span></div>
                <div className="pm-admin-notice pm-admin-notice-success" role="status">Sheet headers, parent IDs, reading references and answer keys passed the checks.{validated.count > 1 && ` ${validated.count} courses validated.`}</div>
                <ImportMetrics stats={validated.stats}/><ImportErrorNotice errors={errors}/>
                <div className="pm-import-actions"><button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={busy} onClick={reset}><ArrowLeft size={16}/> Replace workbook</button><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={busy} onClick={createDraft}>{busy?'Creating drafts…':validated.count===1?'Create draft':'Create drafts'}<ArrowRight size={16}/></button></div>
            </section> : <>
                <div className="pm-import-upload-grid">
                    <section className="pm-admin-panel pm-import-stack"><h2>Upload an Excel workbook</h2>
                        <div className={`pm-import-drop${dragging?' is-dragging':''}`} onDragOver={event=>{event.preventDefault(); if(!busy)setDragging(true);}} onDragLeave={()=>setDragging(false)} onDrop={event=>{event.preventDefault();setDragging(false);if(!busy)void validateWorkbook(event.dataTransfer.files[0]??null);}}>
                            <Upload size={28} aria-hidden="true"/><strong>Drag an .xlsx file here</strong><p>Or choose a file from your device</p>
                            <input ref={input} type="file" className="pm-admin-file-input" accept=".xlsx,.json" disabled={busy} onChange={event=>{const next=event.target.files?.[0]; if(next)void validateWorkbook(next);event.target.value='';}}/>
                            <button type="button" className="pm-admin-button pm-admin-button-primary" onClick={()=>input.current?.click()} disabled={busy}>{busy?'Validating…':'Choose workbook'}</button>
                            {file && <small className="pm-admin-meta">{file.name}</small>}
                        </div>
                        <details className="pm-import-defaults" open={Object.keys(errors).length>0 && !busy ? true : undefined}><summary>Workbook defaults (optional)</summary><p>Category and membership access may be left blank during upload. Both can be set during review before publishing. Excel or JSON, up to 25 courses and 5 MB.</p><div className="pm-course-admin-fields"><AdminChoice id="import-category" label="Default category" value={category} clearable options={dropdowns.course_category??[]} onChange={setCategory}/><AdminChoice id="import-access" label="Default access" value={access} clearable options={(dropdowns.course_access??[]).filter(item=>['free','paid','pro'].includes(item.value))} onChange={setAccess}/></div></details>
                        <ImportErrorNotice errors={errors}/>{file&&Object.keys(errors).length>0&&<button className="pm-admin-button pm-admin-button-quiet" type="button" disabled={busy} onClick={()=>void validateWorkbook(file)}>Validate again</button>}
                    </section>
                    <section className="pm-admin-panel pm-import-stack"><h2>Start with a template</h2><p>Use the PMwaypoint sheet names and headers. Each workbook can create one or more draft courses. Courses contain ordered modules; modules contain ordered lessons. Reading, Takeaways, Cue_Cards, Glossary, Knowledge_Check, References and optional Practice_Scenarios use the lesson ID. Practice_Scenarios contains one practice question and sample answer per lesson; Practice_Examples is separate course-level content. Glossary is optional: add one row per term and meaning, using lesson_id and consecutive term_order values. Revisit pointers use the Reading section order.</p><p>In the Courses sheet, use <code>course_summary</code> for the Course summary (maximum 5,000 characters) and <code>course_description</code> for the full About this course body (maximum 10,000 characters). Practice scenario questions and sample answers allow 6,000 characters each. Use <code>audience</code>, <code>language</code>, <code>source_attribution</code> and <code>course_note</code> for the separate course details. All fields can be edited during draft review.</p><div><a className="pm-admin-button pm-admin-button-quiet" href={`${importRoot}/template`}>Download template <ArrowDown size={16}/></a></div></section>
                </div>
                {drafts.length>0&&<section className="pm-admin-panel pm-import-stack"><h2>Resume draft review</h2>{drafts.map(draft=><Link key={draft.id} href={`${importRoot}/${draft.id}/review`} className="pm-admin-button pm-admin-button-quiet">{draft.title}<ArrowRight size={16}/></Link>)}</section>}
            </>}
        </div>
    </AdminLayout>;
}
