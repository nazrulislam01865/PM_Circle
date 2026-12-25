import { applicationUrl } from '@/lib/application-url';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { PmpManagementTabs, pmpBankUrl } from '@/components/admin/PmpManagementTabs';
import { LinkedPagination } from '@/components/pm/Pagination';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Plus, Save, Search, ShieldCheck, Trash2, Upload, X } from 'lucide-react';
import { QuestionOptionCard } from '@/components/admin/learning/QuestionOptionCard';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { PmpSampleQuestionSelect, type SampleQuestionOption } from '@/components/admin/PmpSampleQuestionSelect';

type Settings = {
    enabled: boolean; full_question_count: number; full_duration_minutes: number;
    focused_question_count: number; focused_duration_minutes: number; shuffle_questions: boolean;
    sample_duration_seconds: number; sample_question_id: number | null; sample_question_ids: number[];
    needs_improvement_below: number; target_below: number; above_target_from: number;
};
type OptionKey = 'A' | 'B' | 'C' | 'D';
type Question = {
    id?: number; code: string; domain: string; difficulty: string; prompt: string;
    options: Record<OptionKey, string>; correct_option: OptionKey; correct_answer_text: string;
    explanation: string; other_options: string | null; takeaway: string | null;
    concepts: string | null; references: string | null; is_active: boolean;
    eco_task_id: string | null; eco_task_focus: string | null; approach: string | null;
    option_rationales: Record<OptionKey, string> | null;
    pmbok_performance_domain: string | null; legacy_knowledge_area: string | null;
    industry: string | null; question_type: string;
    reference_publication: string | null; reference_section: string | null;
    reference_heading: string | null; reference_pdf_page: number | null;
    eco_reference: string | null; review_status: string;
};
type BankRow = Pick<Question, 'code' | 'domain' | 'difficulty' | 'prompt' | 'correct_option' | 'approach' | 'review_status' | 'is_active'> & {id: number};
type QuestionTypeChoice = {value: string; label: string; can_save: boolean};
type Choice = {value: string; label: string};
type Classification = Record<'domain' | 'difficulty' | 'approach' | 'review_status' | 'status', Choice[]>;
type EditorProps = {question: Question | null; questionTypes: QuestionTypeChoice[]; classification: Classification};
type BankProps = {
    tab: 'bank' | 'settings';
    classification: Classification;
    settings: Settings;
    selectedSampleQuestions: SampleQuestionOption[];
    questions: { data: BankRow[]; links: { url: string | null; label: string; active: boolean }[]; total: number } | null;
    stats: { total: number; active: number; ready: number };
    filters: { search: string; domain: string; status: string; review_status: string };
};
const optionKeys: OptionKey[] = ['A', 'B', 'C', 'D'];
const emptyRationales = (): Record<OptionKey, string> => ({ A: '', B: '', C: '', D: '' });
const choiceLabel = (choices: Choice[], value: string, fallback = value) => choices.find(choice => choice.value === value)?.label ?? fallback;
const emptyQuestion = (questionType: string): Question => ({
    code: '', domain: '', difficulty: '', prompt: '',
    options: { A: '', B: '', C: '', D: '' }, correct_option: 'A', correct_answer_text: '',
    explanation: '', other_options: null, takeaway: '', concepts: '', references: null,
    is_active: false, eco_task_id: '', eco_task_focus: '', approach: null,
    option_rationales: emptyRationales(), pmbok_performance_domain: '',
    legacy_knowledge_area: '', industry: '', question_type: questionType,
    reference_publication: '', reference_section: '', reference_heading: '',
    reference_pdf_page: null, eco_reference: '', review_status: '',
});
const editableQuestion = (item: Question): Question => ({
    ...item, options: { ...item.options },
    option_rationales: { ...emptyRationales(), ...(item.option_rationales ?? {}) },
});

export default function PmpQuestionBank(props: BankProps | {editor: EditorProps}) {
    return 'editor' in props && props.editor
        ? <PmpQuestionEditor key={props.editor.question?.id ?? 'new'} {...props.editor}/>
        : <PmpQuestionList {...props as BankProps}/>;
}

function PmpQuestionList({ tab, settings, selectedSampleQuestions, questions, stats, filters, classification }: BankProps) {
    const [rules, setRules] = useState(settings);
    const [query, setQuery] = useState(filters);
    const [file, setFile] = useState<File | null>(null);
    const [activateAll, setActivateAll] = useState(false);
    const [dragging, setDragging] = useState(false);
    const dragDepth = useRef(0);
    const [importStage, setImportStage] = useState<'idle' | 'uploading' | 'processing' | 'complete' | 'failed'>('idle');
    const [uploadPercent, setUploadPercent] = useState(0);
    const fileInput = useRef<HTMLInputElement>(null);
    const [busy, setBusy] = useState(false);
    const [fileMessage, setFileMessage] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const chooseImportFile = (selected: File | null) => {
        if (busy) return;
        setImportStage('idle'); setUploadPercent(0);
        setFileMessage('');
        setErrors(current => { if (!current.file) return current; const rest = { ...current }; delete rest.file; return rest; });
        if (!selected) { setFile(null); return; }
        const extension = selected.name.toLowerCase().split('.').pop();
        if (!['xlsx', 'csv'].includes(extension ?? '')) {
            setFile(null); setFileMessage('Choose an Excel (.xlsx) or CSV (.csv) file.');
            if (fileInput.current) fileInput.current.value = '';
            return;
        }
        if (selected.size === 0) {
            setFile(null); setFileMessage('The selected file is empty. Choose a completed question file.');
            if (fileInput.current) fileInput.current.value = '';
            return;
        }
        if (selected.size > 5 * 1024 * 1024) {
            setFile(null); setFileMessage('The maximum file size is 5 MB.');
            if (fileInput.current) fileInput.current.value = '';
            return;
        }
        setFile(selected);
    };
    const { flash } = usePage<{ flash?: { status?: string } }>().props;
    const otherErrors = Object.entries(errors).filter(([key]) => key !== 'file').map(([, message]) => message);
    const sampleError = Object.entries(errors).find(([key]) => key === 'sample_question_ids' || key.startsWith('sample_question_ids.'))?.[1] ?? errors.sample_question_id;
    const saveSettings = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault(); if (busy) return;
        setBusy(true); setErrors({});
        router.put(applicationUrl('/admin/exam-simulator/pmp/settings'), rules, {
            preserveScroll: true, onError: setErrors, onFinish: () => setBusy(false),
        });
    };
    const importQuestions = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault(); if (!file || busy) return;
        setBusy(true); setErrors({}); setUploadPercent(0); setImportStage('uploading');
        router.post(applicationUrl('/admin/exam-simulator/pmp/questions/import'), { file, activate_all: activateAll }, {
            forceFormData: true, preserveScroll: true,
            onProgress: progress => {
                const percentage = progress?.percentage ?? 0;
                setUploadPercent(percentage);
                if (percentage >= 100) setImportStage('processing');
            },
            onSuccess: () => {
                setImportStage('complete'); setUploadPercent(100);
                setFile(null); setActivateAll(false); setFileMessage('');
                if (fileInput.current) fileInput.current.value = '';
            },
            onError: newErrors => { setErrors(newErrors); setImportStage('failed'); },
            onCancel: () => { setImportStage('idle'); setUploadPercent(0); },
            onFinish: () => setBusy(false),
        });
    };
    const updateRules = (key: keyof Settings, value: Settings[keyof Settings]) => setRules(current => ({ ...current, [key]: value }));
    const filterQuestions = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault(); router.get(applicationUrl('/admin/exam-simulator/pmp/questions'), query, { preserveState: true, preserveScroll: true });
    };
    const switchActive = (item: BankRow) => router.patch(applicationUrl(`/admin/exam-simulator/pmp/questions/${item.id}/status`), {
        is_active: !item.is_active,
    }, { preserveScroll: true, onError: setErrors });
    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [bulkBusy, setBulkBusy] = useState(false);
    // Clear any selection whenever the visible rows change (filter or page navigation).
    useEffect(() => { setSelected(new Set()); }, [questions]);
    const pmpIds = questions?.data.map(item => item.id) ?? [];
    const allSelected = pmpIds.length > 0 && pmpIds.every(id => selected.has(id));
    const toggleOne = (id: number) => setSelected(previous => {
        const next = new Set(previous);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });
    const toggleAll = () => setSelected(previous => {
        const next = new Set(previous);
        if (pmpIds.every(id => next.has(id))) pmpIds.forEach(id => next.delete(id));
        else pmpIds.forEach(id => next.add(id));
        return next;
    });
    const bulkDelete = () => {
        if (!selected.size || bulkBusy) return;
        if (!window.confirm(`Delete ${selected.size} selected question${selected.size === 1 ? '' : 's'}? Questions used in attempts are kept.`)) return;
        setBulkBusy(true); setErrors({});
        router.post(applicationUrl('/admin/exam-simulator/pmp/questions/bulk-delete'), { ids: [...selected] }, {
            preserveScroll: true, preserveState: true,
            onSuccess: () => setSelected(new Set()),
            onError: setErrors,
            onFinish: () => setBulkBusy(false),
        });
    };

    return <AdminLayout active="/admin/exam-simulator/pmp/questions" title="PMP exam management"
        subtitle="Manage the question bank, exam rules and AI tutoring.">
        <Head title="PMP exam management | PMwaypoint"/>
        {flash?.status && <p className="pm-admin-notice pm-admin-notice-success" role="status"><CheckCircle2 size={17}/>{flash.status}</p>}
        {otherErrors.length > 0 && <div className="pm-admin-notice pm-admin-notice-error" role="alert"><AlertCircle size={18}/><span>{otherErrors.join(' ')}</span></div>}
        <PmpManagementTabs active={tab}/>
        <div className="pm-admin-stats pm-pmp-bank-stats">
            <article className="pm-admin-panel pm-admin-stat"><span>Total questions</span><strong className="pm-admin-stat-number">{stats.total}</strong></article>
            <article className="pm-admin-panel pm-admin-stat"><span>Active questions</span><strong className="pm-admin-stat-number">{stats.active}</strong></article>
            <article className="pm-admin-panel pm-pmp-bank-rule-summary">
                <div><span>Full mock · current settings</span><strong>{settings.full_question_count} questions <span aria-hidden="true">·</span> {settings.full_duration_minutes} min</strong>
                    <small>{!settings.enabled ? 'New exams paused' : stats.active >= settings.full_question_count ? 'Ready for new full mocks' : `${settings.full_question_count - stats.active} more active questions needed`}</small></div>
                <Link href={applicationUrl(`${pmpBankUrl}?tab=settings`)} className="pm-admin-button pm-admin-button-quiet">Edit settings</Link>
            </article>
        </div>
        {stats.ready > 0 && <div className="pm-admin-notice" role="status">
            <ShieldCheck size={18} aria-hidden="true"/>
            <span>{stats.ready} approved questions are not active and will not appear in exams.</span>
            <button type="button" className="pm-admin-button pm-admin-button-primary" disabled={busy}
                onClick={() => {
                    if (busy || !window.confirm(`Activate ${stats.ready} approved questions for member exams?`)) return;
                    setBusy(true);
                    router.post(applicationUrl('/admin/exam-simulator/pmp/questions/activate-approved'), {}, {
                        preserveScroll: true, onError: setErrors, onFinish: () => setBusy(false),
                    });
                }}>Activate approved questions</button>
        </div>}
        {tab === 'settings' ? <section className="pm-admin-panel pm-pmp-bank-panel pm-pmp-settings-panel">
            <div className="pm-pmp-bank-heading"><div><h2>Exam configuration</h2>
                <p>Choose the exact number of questions and time allowed for new attempts.</p></div></div>
            <p className="pm-pmp-bank-description">Settings apply to new attempts only; ongoing and completed exams remain unchanged.</p>
            <form className="pm-pmp-bank-form" onSubmit={saveSettings}>
                <div className="pm-pmp-settings-options">
                    <label className="pm-pmp-bank-checkbox"><input type="checkbox" checked={rules.enabled} onChange={e => updateRules('enabled', e.target.checked)}/> Allow members to start new PMP exams</label>
                    <label className="pm-pmp-bank-checkbox"><input type="checkbox" checked={rules.shuffle_questions} onChange={e => updateRules('shuffle_questions', e.target.checked)}/> Rotate and shuffle questions for new attempts</label>
                </div>
                <div className="pm-pmp-rule-sections">
                    <fieldset className="pm-pmp-rule-section"><legend>Full mock exam</legend>
                        <p>Exact question count and duration for every new full mock.</p>
                        <div className="pm-admin-field-grid">
                            <label className="pm-admin-field"><span>Questions per exam</span><input type="number" required min={1} max={180} step={1} value={rules.full_question_count}
                                onChange={e => updateRules('full_question_count', Number(e.target.value))}/></label>
                            <label className="pm-admin-field"><span>Duration (minutes)</span><input type="number" required min={1} max={480} step={1} value={rules.full_duration_minutes}
                                onChange={e => updateRules('full_duration_minutes', Number(e.target.value))}/></label>
                        </div>
                        {stats.active < rules.full_question_count && <p className="pm-pmp-bank-availability" role="status">
                            <AlertCircle size={17} aria-hidden="true"/> {stats.active} active questions are available. New full mocks need {rules.full_question_count}; activate more questions or lower this count.
                        </p>}
                    </fieldset>
                    <fieldset className="pm-pmp-rule-section"><legend>Focused practice</legend>
                        <p>Each focused session uses the configured number from its selected domain.</p>
                        <div className="pm-admin-field-grid">
                            <label className="pm-admin-field"><span>Questions per practice</span><input type="number" required min={1} max={100} step={1} value={rules.focused_question_count}
                                onChange={e => updateRules('focused_question_count', Number(e.target.value))}/></label>
                            <label className="pm-admin-field"><span>Duration (minutes)</span><input type="number" required min={1} max={240} step={1} value={rules.focused_duration_minutes}
                                onChange={e => updateRules('focused_duration_minutes', Number(e.target.value))}/></label>
                        </div>
                    </fieldset>
                    <fieldset className="pm-pmp-rule-section pm-pmp-rule-section-sample"><legend>Sample question &amp; performance</legend>
                        <div className="pm-admin-field-grid">
                            {([['sample_duration_seconds', 'Public sample duration (seconds)', 30, 900],
                                ['needs_improvement_below', 'Needs improvement below (%)', 1, 97],
                                ['target_below', 'Practice target starts at (%)', 2, 98],
                                ['above_target_from', 'Above target starts at (%)', 3, 99]] as const).map(([key, label, min, max]) =>
                                <label className="pm-admin-field" key={key}><span>{label}</span><input type="number" required min={min} max={max} step={1} value={rules[key]}
                                    onChange={e => updateRules(key, Number(e.target.value))}/></label>)}
                            <div className="pm-admin-field pm-pmp-sample-field"><span>Public sample exam questions (optional)</span>
                                <PmpSampleQuestionSelect value={rules.sample_question_ids} initialOptions={selectedSampleQuestions}
                                    disabled={busy} domainOptions={classification.domain} onChange={ids => setRules(current => ({ ...current, sample_question_ids: ids, sample_question_id: ids[0] ?? null }))}/>
                                {sampleError && <small role="alert" className="pm-pmp-sample-error">{sampleError}</small>}
                            </div>
                        </div>
                    </fieldset>
                </div>
                <div className="pm-pmp-settings-footer">
                    <p className="pm-pmp-bank-description">No automatic reduction of questions or exam time. Performance thresholds must increase in order; they are educational labels, not official PMP results.</p>
                    <button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy}><Save size={17}/>{busy ? 'Saving…' : 'Save exam settings'}</button>
                </div>
            </form>
        </section> : questions && <>
            <section className="pm-admin-panel pm-pmp-bank-panel">
                <div className="pm-pmp-bank-heading"><div><h2>Import questions</h2><p>Upload a completed template. Question IDs are generated automatically.</p></div>
                    <a className="pm-admin-button pm-admin-button-quiet" href={applicationUrl("/admin/exam-simulator/pmp/questions/template")}><Download size={17}/> Download Excel template</a></div>
                <form onSubmit={importQuestions} className="pm-pmp-bank-import pm-pmp-import-workflow" noValidate>
                    <div className={`pm-pmp-import-drop${dragging ? ' is-dragging' : ''}${file ? ' has-file' : ''}`}
                        onDragEnter={e => {e.preventDefault(); if (!busy) {dragDepth.current++; setDragging(true);}}}
                        onDragOver={e => {e.preventDefault(); e.dataTransfer.dropEffect = busy ? 'none' : 'copy';}}
                        onDragLeave={e => {e.preventDefault(); dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false);}}
                        onDrop={e => {e.preventDefault(); dragDepth.current = 0; setDragging(false); if (busy) return;
                            if (fileInput.current) fileInput.current.value = ''; if (e.dataTransfer.files.length !== 1) {chooseImportFile(null); setFileMessage('Choose one question file at a time.'); return;} chooseImportFile(e.dataTransfer.files[0]);}}>
                        <FileSpreadsheet size={28} aria-hidden="true" className="pm-pmp-import-file-icon"/>
                        <div className="pm-pmp-import-copy">
                            <strong id="pmp-import-label">{file ? 'Question file selected' : 'Drag and drop your question file'}</strong>
                            {file ? <><span className="pm-pmp-import-filename is-selected" title={file.name}>{file.name}</span><small>{file.size < 1024 * 1024 ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${(file.size / (1024 * 1024)).toFixed(2)} MB`}</small></>
                                : <small>Excel (.xlsx) or CSV (.csv) · up to 1,000 questions · 5 MB max</small>}
                        </div>
                        <div className="pm-pmp-import-file-actions">
                            <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={busy} onClick={() => fileInput.current?.click()}>{file ? 'Change file' : 'Choose file'}</button>
                            <input id="pmp-import-file" ref={fileInput} className="pm-pmp-import-input" type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                                aria-labelledby="pmp-import-label" aria-describedby={fileMessage || errors.file ? 'pmp-import-error' : undefined} disabled={busy} tabIndex={-1}
                                onChange={e => chooseImportFile(e.target.files?.[0] ?? null)}/>
                            {file && <button type="button" className="pm-pmp-import-remove" disabled={busy} aria-label="Remove selected file" onClick={() => {chooseImportFile(null); if (fileInput.current) fileInput.current.value = '';}}><X size={17}/></button>}
                        </div>
                    </div>
                    {(fileMessage || errors.file) && <div id="pmp-import-error" className="pm-admin-notice pm-admin-notice-error pm-pmp-import-error" role="alert"><AlertCircle size={17}/><span>{fileMessage || errors.file}</span></div>}
                    {(importStage !== 'idle') && <div className="pm-pmp-import-progress" role="status" aria-live="polite">
                        <span>{importStage === 'uploading' ? `Uploading file: ${uploadPercent}%`
                            : importStage === 'processing' ? 'Upload complete. Validating and saving questions…'
                            : importStage === 'complete' ? 'Import completed successfully.'
                            : 'Import failed. Check the error above and correct the file.'}</span>
                        {importStage === 'processing' ? <progress aria-label="Validating and saving questions" max={100}/>
                            : importStage !== 'failed' && <progress aria-label="Question file upload progress" max={100} value={importStage === 'complete' ? 100 : uploadPercent}/>}
                    </div>}
                    <div className="pm-pmp-import-footer">
                        <label className="pm-pmp-bank-checkbox pm-pmp-import-activation">
                            <input type="checkbox" checked={activateAll} disabled={busy} onChange={event => setActivateAll(event.target.checked)}/>
                            <span><strong>Activate all imported questions immediately</strong><small>{activateAll ? 'All imported questions will be approved and active.' : 'The review status in the file will be respected.'}</small></span>
                        </label>
                        <button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={!file || busy}>
                            <Upload size={17} aria-hidden="true"/>{busy ? 'Importing…' : 'Import questions'}
                        </button>
                    </div>
                </form>
            </section>
            <section className="pm-admin-panel pm-pmp-bank-panel">
                <div className="pm-pmp-bank-heading"><div><h2>Question bank</h2><p>Review imported answers and explanations before making a question active.</p></div>
                    <Link href={applicationUrl(`${pmpBankUrl}/create`)} className="pm-admin-button pm-admin-button-primary"><Plus size={17}/> Add question</Link></div>
                <form onSubmit={filterQuestions} className="pm-pmp-bank-filters">
                    <label className="pm-admin-field"><span>Search code or question</span><input value={query.search} onChange={e => setQuery(s => ({ ...s, search: e.target.value }))} placeholder="Search the question bank"/></label>
                    <AdminChoice id="pmp-filter-domain" label="Domain" value={query.domain} placeholder="All domains" clearable options={classification.domain} onChange={value => setQuery(s => ({...s, domain: value}))}/>
                    <AdminChoice id="pmp-filter-status" label="Status" value={query.status} options={[{value:"all",label:"All statuses"}, ...classification.status]} onChange={value => setQuery(s => ({...s, status: value}))}/>
                    <AdminChoice id="pmp-filter-review" label="Review status" value={query.review_status} placeholder="All reviews" clearable options={classification.review_status} onChange={value => setQuery(s => ({...s, review_status: value}))}/>
                    <button type="submit" className="pm-admin-button pm-admin-button-quiet"><Search size={16}/> Filter</button>
                </form>
                {questions.data.length > 0 && <div className="pm-pmp-bank-bulkbar">
                    <label className="pm-pmp-bank-bulk-selectall"><input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all questions on this page"/><span>{selected.size > 0 ? `${selected.size} selected` : 'Select all on page'}</span></label>
                    {selected.size > 0 && <div className="pm-pmp-bank-bulkactions">
                        <button type="button" className="pm-admin-button pm-admin-button-danger" disabled={bulkBusy} onClick={bulkDelete}><Trash2 size={15}/>{bulkBusy ? ' Deleting…' : ' Delete selected'}</button>
                        <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={bulkBusy} onClick={() => setSelected(new Set())}><X size={15}/> Clear</button>
                    </div>}
                </div>}
                <div className="pm-pmp-bank-table-wrap"><table className="pm-pmp-bank-table"><thead><tr><th className="pm-pmp-bank-select-col"><input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Select all questions on this page"/></th><th>Question</th><th>Domain / approach</th><th>Correct</th><th>Review</th><th>Status</th><th>Actions</th></tr></thead><tbody>
                    {questions.data.map(item => <tr key={item.id} className={selected.has(item.id) ? 'is-selected' : ''}><td className="pm-pmp-bank-select-col"><input type="checkbox" checked={selected.has(item.id)} onChange={() => toggleOne(item.id)} aria-label={`Select question ${item.code}`}/></td><td><strong>{item.code}</strong><small>{item.prompt}</small></td><td>{choiceLabel(classification.domain, item.domain)}<small>{choiceLabel(classification.difficulty, item.difficulty)}{item.approach ? ` · ${choiceLabel(classification.approach, item.approach)}` : ''}</small></td><td>{item.correct_option}</td>
                        <td><span className="pm-pmp-bank-status">{choiceLabel(classification.review_status, item.review_status ?? 'Approved')}</span></td>
                        <td><span className={`pm-pmp-bank-status ${item.is_active ? 'is-active' : ''}`}>{choiceLabel(classification.status, item.is_active ? 'active' : 'inactive', item.is_active ? 'Active' : 'Inactive')}</span></td>
                        <td><div className="pm-pmp-bank-row-actions"><Link href={applicationUrl(`${pmpBankUrl}/${item.id}/edit`)} className="pm-admin-button pm-admin-button-quiet">Edit</Link>
                            <button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={() => switchActive(item)} disabled={!item.is_active && item.review_status !== 'Approved'}
                                title={!item.is_active && item.review_status !== 'Approved' ? 'Approve this question before activating it' : undefined}>
                                {item.is_active ? 'Deactivate' : 'Activate'}</button></div></td></tr>)}
                    </tbody></table>{questions.data.length === 0 && <p className="pm-pmp-bank-description">No questions match your filters.</p>}</div>
                <LinkedPagination links={questions.links} label="Question pages" preserveState/>
            </section>
        </>}
    </AdminLayout>;
}

function PmpQuestionEditor({question: initial, questionTypes, classification}: EditorProps) {
    const [question, setQuestion] = useState<Question | null>(() => initial ? editableQuestion(initial) : emptyQuestion(''));
    const [busy, setBusy] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const selectedType = questionTypes.find(type => type.value === question?.question_type);
    const canSaveType = selectedType?.can_save === true;
    const classificationReady = !!question && (['domain', 'difficulty', 'review_status'] as const).every(field => classification[field].some(option => option.value === question[field]));
    const saveQuestion = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault(); if (!question || busy || !canSaveType || !classificationReady) return;
        setBusy(true); setErrors({});
        const url = question.id ? `/admin/exam-simulator/pmp/questions/${question.id}` : '/admin/exam-simulator/pmp/questions';
        const options = { preserveScroll: false, onError: setErrors, onFinish: () => setBusy(false) };
        // Store the exact Correct Answer text alongside the letter, as in column M.
        const payload = { ...question, correct_answer_text: question.options[question.correct_option], explanation: question.explanation?.trim() ? question.explanation : (question.option_rationales?.[question.correct_option] ?? '') };
        if (question.id) router.put(applicationUrl(url), payload, options);
        else router.post(applicationUrl(url), payload, options);
    };
    const updateQuestion = (key: keyof Question, value: Question[keyof Question]) => setQuestion(current => current
        ? { ...current, [key]: value, ...(key === 'review_status' && value !== 'Approved' ? { is_active: false } : {}) }
        : null);
    return <AdminLayout active={pmpBankUrl} title={initial ? `Edit ${initial.code}` : 'Add PMP question'} subtitle="Manage question content and answer explanations.">
        <Head title="PMP question editor | PMwaypoint"/>
        {Object.keys(errors).length > 0 && <div className="pm-admin-notice pm-admin-notice-error" role="alert"><AlertCircle size={18}/><span>{Object.values(errors).join(' ')}</span></div>}
        {(!classification.domain.length || !classification.difficulty.length || !classification.review_status.length) && <p className="pm-admin-notice pm-admin-notice-error" role="alert">Configure active PMP domains, difficulties and review statuses in Master Data before adding questions.</p>}
        {!questionTypes.length && <p className="pm-admin-notice pm-admin-notice-error" role="alert">No active question type is configured. Check Question types in Master Data.</p>}
        {question && <section id="pmp-question-editor" className="pm-admin-panel pm-pmp-bank-panel" aria-label="Question editor">
            <div className="pm-pmp-bank-heading"><div><h2>{question.id ? `Edit ${question.code}` : 'New PMP question'}</h2><p>Questions already used in exams cannot be edited. Deactivate them and add a new version instead.</p></div>
                <Link href={applicationUrl(pmpBankUrl)} className="pm-admin-button pm-admin-button-quiet">Close editor</Link></div>
            <form className="pm-pmp-bank-form" onSubmit={saveQuestion}>
                <div className="pm-pmp-bank-form-section">
                    <h3>Question classification</h3>
                    <p>Fields follow the official PMwaypoint PMP Excel question bank. Question IDs are generated automatically.</p>
                    <div className="pm-admin-field-grid">
                        <AdminChoice id="pmp-edit-domain" label="Exam Domain" value={question.domain} options={classification.domain} required onChange={value => updateQuestion('domain', value)}/>
                        <label className="pm-admin-field"><span>ECO Task ID</span><input maxLength={24} value={question.eco_task_id ?? ''} onChange={e => updateQuestion('eco_task_id', e.target.value)}/></label>
                        <label className="pm-admin-field"><span>ECO Task Focus</span><input maxLength={255} value={question.eco_task_focus ?? ''} onChange={e => updateQuestion('eco_task_focus', e.target.value)}/></label>
                        <AdminChoice id="pmp-edit-difficulty" label="Difficulty" value={question.difficulty} options={classification.difficulty} required onChange={value => updateQuestion('difficulty', value)}/>
                        <AdminChoice id="pmp-edit-approach" label="Approach" value={question.approach ?? ''} options={classification.approach} placeholder="Select approach" clearable onChange={value => updateQuestion('approach', value || null)}/>
                        <label className="pm-admin-field"><span>Industry</span><input maxLength={120} value={question.industry ?? ''} onChange={e => updateQuestion('industry', e.target.value)}/></label>
                        <AdminChoice id="pmp-edit-type" label="Question Type" value={question.question_type} options={questionTypes} placeholder="Select question type" required onChange={value => updateQuestion('question_type', value)} error={errors.question_type}/>
                    </div>
                </div>
                {selectedType && !canSaveType && <p className="pm-admin-notice pm-admin-notice-error" role="status">This question type is available in Master Data, but PMP answer handling and scoring are not implemented for it yet. Select a supported type to save.</p>}
                <div className="pm-pmp-bank-form-section">
                    <h3>Question and answer options</h3>
                    <label className="pm-admin-field"><span>Question</span><textarea required rows={4} maxLength={10000} value={question.prompt} onChange={e => updateQuestion('prompt', e.target.value)}/></label>
                    <fieldset className="pm-question-option-list"><legend>Answer options (select one correct)</legend>{optionKeys.map(key => {
                        const correct = question.correct_option === key;
                        return <QuestionOptionCard key={key} label={`Option ${key}`} name="pmp-correct-option" correct={correct} answer={question.options[key]} explanation={(correct ? question.explanation || question.option_rationales?.[key] : question.option_rationales?.[key]) ?? ''} explanationRequired={false}
                            onSelect={()=>setQuestion(current=>{if(!current||current.correct_option===key)return current;const rationales={...emptyRationales(),...current.option_rationales};if(!rationales[current.correct_option]?.trim()&&current.explanation?.trim())rationales[current.correct_option]=current.explanation;return {...current,correct_option:key,option_rationales:rationales,explanation:rationales[key]??''};})}
                            onAnswer={text=>setQuestion(current=>current?{...current,options:{...current.options,[key]:text}}:null)}
                            onExplanation={text=>setQuestion(current=>current?{...current,option_rationales:{...emptyRationales(),...current.option_rationales,[key]:text},...(current.correct_option===key?{explanation:text}:{})}:null)}
                            answerError={errors[`options.${key}`]} explanationError={errors[`option_rationales.${key}`] || (correct?errors.explanation:undefined)}/>;
                    })}</fieldset>
                </div>
                <div className="pm-pmp-bank-form-section">
                    <h3>Additional learning feedback</h3>
                    <div className="pm-admin-field-grid pm-pmp-feedback-grid">
                        <label className="pm-admin-field"><span>Key Takeaway</span><textarea rows={5} maxLength={10000} value={question.takeaway ?? ''} onChange={e => updateQuestion('takeaway', e.target.value)}/></label>
                        <label className="pm-admin-field"><span>Related Concepts</span><textarea rows={5} maxLength={10000} value={question.concepts ?? ''} onChange={e => updateQuestion('concepts', e.target.value)}/></label>
                    </div>
                    {!optionKeys.some(key => Boolean(question.option_rationales?.[key]?.trim())) && Boolean(question.other_options) &&
                        <label className="pm-admin-field"><span>Legacy other-option explanations</span><textarea rows={2} maxLength={10000} value={question.other_options ?? ''} onChange={e => updateQuestion('other_options', e.target.value)}/></label>}
                </div>
                <div className="pm-pmp-bank-form-section">
                    <h3>Source references and review</h3>
                    <div className="pm-admin-field-grid">
                        <label className="pm-admin-field"><span>PMBOK 8 Performance Domain</span><input maxLength={150} value={question.pmbok_performance_domain ?? ''} onChange={e => updateQuestion('pmbok_performance_domain', e.target.value)}/></label>
                        <label className="pm-admin-field"><span>Legacy Knowledge Area</span><input maxLength={150} value={question.legacy_knowledge_area ?? ''} onChange={e => updateQuestion('legacy_knowledge_area', e.target.value)}/></label>
                        <label className="pm-admin-field"><span>Reference Publication</span><input maxLength={255} value={question.reference_publication ?? ''} onChange={e => updateQuestion('reference_publication', e.target.value)}/></label>
                        <label className="pm-admin-field"><span>Reference Section</span><input maxLength={100} value={question.reference_section ?? ''} onChange={e => updateQuestion('reference_section', e.target.value)}/></label>
                        <label className="pm-admin-field"><span>Reference Heading</span><input maxLength={255} value={question.reference_heading ?? ''} onChange={e => updateQuestion('reference_heading', e.target.value)}/></label>
                        <label className="pm-admin-field"><span>Reference PDF Page</span><input type="number" min={1} max={32767} value={question.reference_pdf_page ?? ''} onChange={e => updateQuestion('reference_pdf_page', e.target.value ? Number(e.target.value) : null)}/></label>
                        <label className="pm-admin-field"><span>ECO Reference</span><input maxLength={350} value={question.eco_reference ?? ''} onChange={e => updateQuestion('eco_reference', e.target.value)}/></label>
                        <AdminChoice id="pmp-edit-review" label="Review Status" value={question.review_status} options={classification.review_status} required onChange={value => updateQuestion('review_status', value)}/>
                    </div>
                    {!question.reference_publication && !question.reference_section && !question.reference_heading && !question.eco_reference && Boolean(question.references) &&
                        <label className="pm-admin-field"><span>Legacy references</span><textarea rows={2} value={question.references ?? ''} onChange={e => updateQuestion('references', e.target.value)}/></label>}
                    <label className="pm-pmp-bank-checkbox"><input type="checkbox" checked={question.is_active} disabled={question.review_status !== 'Approved'}
                        onChange={e => updateQuestion('is_active', e.target.checked)}/> Active for new attempts</label>
                    {question.review_status !== 'Approved' && <p className="pm-pmp-bank-description">Approve the question after editorial review to make activation available. Drafts cannot appear in new exams.</p>}
                </div>
                <div className="pm-pmp-editor-actions" role="group" aria-label="Question editor actions"><Link href={applicationUrl(pmpBankUrl)} className="pm-admin-button pm-admin-button-quiet" aria-disabled={busy} onClick={e => {if (busy) e.preventDefault();}}>Cancel</Link><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy || !canSaveType || !classificationReady}><Save size={17}/>{busy ? 'Saving…' : question.id ? 'Save changes' : 'Add question'}</button></div>
            </form>
        </section>}
    </AdminLayout>;
}
