import { Formatted } from '@/components/learning/Formatted';
import { RichField } from '@/components/admin/learning/RichField';
import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { LinkedPagination } from '@/components/pm/Pagination';
import { router, usePage } from '@inertiajs/react';
import { BookOpen, CheckCircle2, ChevronDown, ChevronRight, CircleHelp, Download, FileText, Folder, Plus, Save, Search, UploadCloud, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { CourseFileUpload } from './CourseFileUpload';
import { QuestionAnswerFields, blankOptionExplanations, newQuestionAnswers, type AnswerFields } from './QuestionAnswerFields';
import { isChoiceQuestion, questionTypeLabel, type QuestionType } from '@/components/learning/questionAnswerTypes';

type Section = { title: string; topics: string[] };
type Course = { id: number; title: string; outline: Section[]; lessons: {uid?: string; title: string; section_title?: string; topic_title?: string; reading_sections?: {heading:string}[]}[] };
type Question = AnswerFields & { id: number; lesson_uid: string | null; scenario_text: string | null; scenario_video_url: string | null; code: string; section_title: string; topic_title: string; kind: 'question' | 'scenario'; difficulty: 'Easy' | 'Moderate' | 'Hard'; prompt: string; explanation: string | null; incorrect_feedback?: string | null; revisit_section_order?: number | null; is_published: boolean };
type Resource = { id: number; title: string; section_title: string; lesson_uid: string | null; description: string | null; kind: 'file' | 'link' | 'reference'; url: string | null; original_name: string | null; is_published: boolean };
type Page<T> = { data: T[]; links: { url: string | null; label: string; active: boolean }[]; total: number; from: number | null; to: number | null };
type DropdownOption = { value: string; label: string };
type Dropdowns = Record<string, DropdownOption[]>;
export type LessonContentData = { initialTab?: 'questions' | 'resources' | 'references'; initialLesson?: string | null; questions: Page<Question>; resources: Page<Resource>; filters: { search: string; section: string; type: string } };
type QuestionInput = Omit<Question, 'id' | 'correct_option'> & { correct_option: Question['correct_option'] | '' };
const initialQuestion = (course: Course): QuestionInput => ({
    code: '', lesson_uid: null, scenario_text: '', scenario_video_url: '', section_title: course.outline[0]?.title ?? '', topic_title: course.outline[0]?.topics[0] ?? '',
    kind: 'question', question_type:undefined, difficulty: 'Moderate', prompt: '', options: { A: '', B: '', C: '', D: '' },
    correct_option: '', option_explanations:blankOptionExplanations(), explanation: '', is_published: false,
});
function questionDefaults(course: Course, dropdowns: Dropdowns): QuestionInput {
    const preferred = (group: string, value: string) => {
        const options = dropdowns[group] ?? [];
        return options.some(option => option.value === value) ? value : (options[0]?.value ?? '');
    };
    return {
        ...initialQuestion(course),
        ...(dropdowns.question_type?.length ? newQuestionAnswers(dropdowns.question_type[0].value as QuestionType) : {}),
        explanation: '',
        kind: preferred('course_question_kind', 'question') as QuestionInput['kind'],
        difficulty: preferred('course_question_difficulty', 'Moderate') as QuestionInput['difficulty'],
    };
} 

export function LessonContentManager({ course, questions, resources, filters, dropdowns, initialTab = 'questions', initialLesson, onClose, onBusyChange, resourceHub=false }: LessonContentData & { course: Course; dropdowns: Dropdowns; resourceHub?:boolean; onClose: () => void; onBusyChange: (busy:boolean) => void }) {
    const { can } = useAdminAccess();
    const canUpload = can('courses.upload');
    const canExport = can('courses.export');
    const canPublish = can('courses.publish');
    const tab = initialTab;
    const selectedLesson = course.lessons.find(lesson => lesson.uid && lesson.uid === initialLesson);
    const resourceLessons=course.lessons.filter(lesson=>lesson.uid&&lesson.section_title);
    const scopedQuestionDefaults = (): QuestionInput => ({ ...questionDefaults(course, dropdowns), ...(selectedLesson?.section_title && selectedLesson.topic_title ? { lesson_uid: selectedLesson.uid ?? null, section_title: selectedLesson.section_title, topic_title: selectedLesson.topic_title } : {}) });
    const [importOpen, setImportOpen] = useState(false);
    const [resourceFormOpen, setResourceFormOpen] = useState(false);
    const [search, setSearch] = useState(filters.search);
    const [filterSection, setFilterSection] = useState(filters.section);
    const [filterType, setFilterType] = useState(filters.type);
    const [editingId, setEditingId] = useState<number | null>(null);
    const [questionFormOpen, setQuestionFormOpen] = useState(false);
    const [questionInput, setQuestionInput] = useState<QuestionInput>(scopedQuestionDefaults);
    const [questionErrors, setQuestionErrors] = useState<Record<string, string>>({});
    const [questionBusy, setQuestionBusy] = useState(false);
    const [importFile, setImportFile] = useState<File | null>(null);
    const [publishAll, setPublishAll] = useState(false);
    const [importing, setImporting] = useState(false);
    const [progress, setProgress] = useState<number | null>(null);
    const [resourceInput, setResourceInput] = useState({ title: '', section_title: selectedLesson?.section_title || course.outline[0]?.title || '', lesson_uid: selectedLesson?.uid ?? '', description: '', kind: (tab==='references'?'reference':dropdowns.course_resource_kind?.[0]?.value ?? '') as 'file' | 'link' | 'reference', url: '', is_published: false });
    const [resourceFile, setResourceFile] = useState<File | null>(null);
    const [editingResourceId, setEditingResourceId] = useState<number | null>(null);
    const [resourceErrors, setResourceErrors] = useState<Record<string, string>>({});
    const [resourceBusy, setResourceBusy] = useState(false);
    const [resourceProgress, setResourceProgress] = useState<number | null>(null);
    const [switching, setSwitching] = useState<number | null>(null);
    const [loading, setLoading] = useState(false);
    const [requestError, setRequestError] = useState('');
    const working = questionBusy || resourceBusy || importing || switching !== null || loading;
    const failure = {
        onBefore: () => setRequestError(''),
        onHttpException: (response: {status:number}) => {setRequestError(response.status===429?'Too many requests. Try again shortly.':response.status===403||response.status===419?'Your access or session changed. Reload and sign in again if needed.':response.status===404?'The saved content no longer exists. Reload the lesson.':'The request could not be completed. Please try again.');return false as const;},
        onNetworkError: () => {setRequestError('Connection failed. Please try again.');return false as const;},
    };
    useEffect(() => { onBusyChange(working); return () => onBusyChange(false); }, [working,onBusyChange]);
    const [importErrors, setImportErrors] = useState<Record<string,string>>({});
    const { flash } = usePage<{ flash?: { status?: string }; errors?: Record<string,string> }>().props;
    const base = `/admin/learning/courses/${course.id}`;
    const choices = (group: string, selected?: string): DropdownOption[] => {
        const options = dropdowns[group] ?? [];
        return selected && !options.some(option => option.value === selected)
            ? [...options, { value: selected, label: `${selected} (inactive)` }]
            : options;
    };
    const sections = course.outline.map(section => ({ value: section.title, label: section.title }));
    const topics = course.outline.find(section => section.title === questionInput.section_title)?.topics ?? [];
    const fieldError = (key: string) => questionErrors[key] && <small className="pm-admin-error" role="alert">{questionErrors[key]}</small>;
    const resetQuestion = () => { setEditingId(null); setQuestionInput(scopedQuestionDefaults()); setQuestionErrors({}); setQuestionFormOpen(false); };
    const editQuestion = (question: Question) => { setEditingId(question.id); setQuestionInput({ code: question.code, lesson_uid: question.lesson_uid, scenario_text: question.scenario_text ?? '', scenario_video_url: question.scenario_video_url ?? '', section_title: question.section_title, topic_title: question.topic_title, kind: question.scenario_text?.trim()||question.scenario_video_url?.trim()?'scenario':question.kind, question_type: question.question_type??'single_choice', difficulty: question.difficulty, prompt: question.prompt, options: question.options, correct_option: question.correct_option, explanation: question.explanation ?? '', incorrect_feedback: question.incorrect_feedback ?? '', option_explanations: question.option_explanations ?? blankOptionExplanations(question.question_type), revisit_section_order:question.revisit_section_order ?? null, is_published: question.is_published }); setQuestionFormOpen(true); setQuestionErrors({});  };
    useEffect(() => {
        if (questionFormOpen) document.getElementById('course-question-form')?.scrollIntoView({ block: 'nearest' });
    }, [questionFormOpen, editingId]);
    const submitQuestion = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault(); if (working) return; setQuestionBusy(true); setQuestionErrors({});
        const callbacks = { ...failure, preserveScroll: true, onError: (errors: Record<string, string>) => setQuestionErrors(errors), onSuccess: () => resetQuestion(), onFinish: () => setQuestionBusy(false) };
        if (editingId) router.put(applicationUrl(`${base}/questions/${editingId}`), { ...questionInput, revisit_section_order:null, ...(questionInput.kind==='question'?{scenario_text:null,scenario_video_url:null}:{}) }, callbacks);
        else router.post(applicationUrl(`${base}/questions`), { ...questionInput, revisit_section_order:null, ...(questionInput.kind==='question'?{scenario_text:null,scenario_video_url:null}:{}) }, callbacks);
    };
    const submitImport = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault(); if (!importFile || working) return;
        setImporting(true); setProgress(0); setImportErrors({});
        router.post(applicationUrl(`${base}/questions/import`), { file: importFile, publish_all: publishAll, lesson_uid: initialLesson || null }, {
            ...failure, forceFormData: true, preserveScroll: true,
            onProgress: next => setProgress(next?.percentage ?? 0),
            onError: next => setImportErrors(next),
            onSuccess: () => { setImportFile(null); setProgress(null); },
            onFinish: () => setImporting(false),
        });
    };
    const updateQuestionStatus = (question: Question) => {
        if (working) return; setSwitching(question.id); router.patch(applicationUrl(`${base}/questions/${question.id}/status`), {}, { ...failure, preserveScroll: true, onError: errors=>setRequestError(Object.values(errors).join(" ")), onFinish: () => setSwitching(null) });
    };
    const updateResourceStatus = (resource: Resource) => {
        if (working) return; setSwitching(resource.id); router.patch(applicationUrl(`${base}/resources/${resource.id}/status`), {}, { ...failure, preserveScroll: true, onError: errors=>setRequestError(Object.values(errors).join(" ")), onFinish: () => setSwitching(null) });
    };
    const editResource = (resource: Resource) => {
        setEditingResourceId(resource.id);
        setResourceFormOpen(true);
        setResourceInput({ title: resource.title, section_title: resource.section_title, lesson_uid: resource.lesson_uid ?? '', description: resource.description ?? '', kind: resource.kind, url: resource.url ?? '', is_published: resource.is_published });
        setResourceFile(null); setResourceErrors({});
        
    };
    useEffect(() => {
        if (resourceFormOpen) document.getElementById('course-resource-editor')?.scrollIntoView({ block: 'nearest' });
    }, [resourceFormOpen, editingResourceId]);
    const cancelResource = () => { setResourceFormOpen(false); setEditingResourceId(null); setResourceFile(null); setResourceErrors({}); setResourceInput({ title: '', section_title: selectedLesson?.section_title || course.outline[0]?.title || '', lesson_uid: selectedLesson?.uid ?? '', description: '', kind: (tab==='references'?'reference':dropdowns.course_resource_kind?.[0]?.value ?? '') as 'file' | 'link' | 'reference', url: '', is_published: false }); };
    const saveResource = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault(); if (working) return; if(!resourceInput.lesson_uid){setResourceErrors({lesson_uid:'Select a lesson for this resource.'});return;} setResourceBusy(true); setResourceErrors({}); setResourceProgress(null);
        router.post(applicationUrl(editingResourceId ? `${base}/resources/${editingResourceId}` : `${base}/resources`), {
            ...resourceInput, file: resourceInput.kind === 'file' ? resourceFile : undefined,
            ...(editingResourceId ? { _method: 'PUT' } : {}),
        }, {
            ...failure, forceFormData: true, preserveScroll: true,
            onError: errors => setResourceErrors(errors),
            onProgress: next => setResourceProgress(next?.percentage ?? null),
            onSuccess: () => cancelResource(),
            onFinish: () => { setResourceBusy(false); setResourceProgress(null); },
        });
    };
    const navigateTo = (data: Record<string,string>) => {
        if (working) return;
        setLoading(true);
        router.get(applicationUrl(`${base}/edit`), {...data,...(resourceHub?{editor_section:'course-resources'}:{})}, {...failure, preserveState:true, preserveScroll:true, only:['lessonContent'], onError:errors=>setRequestError(Object.values(errors).join(' ')), onFinish:()=>setLoading(false)});
    };
    const applyFilters = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); navigateTo({tab:'questions', search, section:selectedLesson ? '' : filterSection, type:filterType, ...(initialLesson ? {lesson:initialLesson} : {})}); };
    const navigate = (next: 'questions' | 'resources' | 'references', lesson = initialLesson) => navigateTo({tab:next, ...(lesson ? {lesson} : {})});
    return <div className="pm-lesson-content-manager">
        {!resourceHub&&!selectedLesson && <div className="pm-course-admin-heading"><div><h3 className="pm-admin-subheading">Shared course content</h3><p>Manage questions and resources across the course.</p></div><button type="button" className="pm-admin-button" disabled={working} onClick={onClose}>Close</button></div>}
        {!resourceHub&&selectedLesson && <p className="pm-admin-meta">Questions and resources are saved separately from lesson content.</p>}
        {requestError && <p role="alert" className="pm-admin-notice pm-admin-notice-error">{requestError}</p>}
        {loading && <p role="status" className="pm-admin-meta">Loading content…</p>}
        {flash?.status && <p role="status" className="pm-admin-notice pm-admin-notice-success"><CheckCircle2 size={17}/>{flash.status}</p>}
        {!resourceHub&&!selectedLesson && <div className="pm-course-content-tabs" aria-label="Lesson content management">
            <button type="button" aria-pressed={tab === 'questions'} className={tab === 'questions' ? 'is-active' : ''} disabled={tab === 'questions' || working} onClick={() => navigate('questions')}><CircleHelp aria-hidden="true"/><span>Questions</span></button>
            <button type="button" aria-pressed={tab === 'resources'} className={tab === 'resources' ? 'is-active' : ''} disabled={tab === 'resources' || working} onClick={() => navigate('resources')}><Folder aria-hidden="true"/><span>Resources</span></button>
            <button type="button" aria-pressed={tab === 'references'} className={tab === 'references' ? 'is-active' : ''} disabled={tab === 'references' || working} onClick={() => navigate('references')}><BookOpen aria-hidden="true"/><span>References</span></button>
        </div>}
        {tab === 'questions' ? <div className="pm-course-content-stack">
            <section className="pm-course-attachment-import">
                <button type="button" className="pm-admin-repeat-toggle pm-course-import-toggle" aria-expanded={importOpen} aria-controls="lesson-question-import" disabled={working||!canUpload} onClick={()=>setImportOpen(previous=>!previous)}>{importOpen ? <ChevronDown size={18}/> : <ChevronRight size={18}/>}<UploadCloud size={18}/><strong>Import questions</strong><span className="pm-admin-meta">Excel or CSV</span></button>
                <div id="lesson-question-import" hidden={!importOpen} className="pm-course-import-body">
                <div className="pm-course-admin-heading"><div><p>{selectedLesson ? `All imported questions will be assigned to ${selectedLesson.title}. Section and topic may be blank or match this lesson.` : 'Choose a lesson below to import lesson-specific questions, or import shared course practice questions.'}</p></div><div className="pm-course-admin-row-actions">{canExport&&<><a href={applicationUrl("/admin/learning/courses/questions/template")} className="pm-admin-button"><Download size={16}/> Excel template</a><a href={applicationUrl("/admin/learning/courses/questions/lesson-template")} className="pm-admin-button"><Download size={16}/> Scenario CSV template</a></>}</div></div>
                {!selectedLesson && <AdminChoice id="question-filter-lesson" label="Question assignment / import target" value={initialLesson || 'all'} options={[{value:'all',label:'All course questions / shared topic import'}, ...course.lessons.filter(lesson => lesson.uid && lesson.section_title && lesson.topic_title).map(lesson => ({value:lesson.uid!,label:lesson.title}))]} disabled={working} onChange={value => navigateTo({tab:'questions', ...(value === 'all' ? {} : {lesson:value})})}/>}
                <form className="pm-course-content-import" onSubmit={submitImport}>
                    <CourseFileUpload label="Question file" file={importFile} accept=".xlsx,.csv" formats="Excel (.xlsx) or CSV" maxMb={5} chooseLabel="Choose question file" disabled={working||!canUpload} error={importErrors.file} onChange={file=>{setImportFile(file);setImportErrors({});}}/>
                    <div className="pm-course-content-actions">
                        {canPublish && <label className="pm-course-admin-publish"><input type="checkbox" checked={publishAll} onChange={e => setPublishAll(e.target.checked)}/><span><strong>Publish imported questions immediately</strong></span></label>}
                        <button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={!canUpload||!importFile || working}><UploadCloud size={16}/>{importing ? 'Importing…' : 'Import questions'}</button>
                    </div>
                </form>
                {Object.entries(importErrors).filter(([key])=>key!=='file').map(([key,message]) => <p key={key} className="pm-admin-error" role="alert">{message}</p>)}
                {importing && <div className="pm-course-content-upload" aria-live="polite"><div className="pm-course-content-track" role="progressbar" aria-valuenow={progress ?? 0} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progress ?? 0}%` }}/></div><small>{progress === 100 ? 'Upload complete · Validating and saving…' : `Uploading ${progress ?? 0}%`}</small></div>}
                </div>
            </section>
            <section className="pm-course-admin-section pm-course-attachment-panel" id="course-question-editor">
                <div className="pm-course-admin-heading"><div><h2>{selectedLesson ? 'Lesson questions' : 'Question bank'}</h2><p>{questions.total} {questions.total===1?'question':'questions'}</p></div><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={working || !dropdowns.question_type?.length} onClick={() => { if (questionFormOpen && editingId === null) resetQuestion(); else { setEditingId(null); setQuestionInput(scopedQuestionDefaults()); setQuestionErrors({}); setQuestionFormOpen(true); } }}>{questionFormOpen && !editingId ? <X size={16}/> : <Plus size={16}/>} {questionFormOpen && !editingId ? 'Close form' : 'Add question'}</button></div>
                {questionFormOpen && <form id="course-question-form" className="pm-course-content-question-form" onSubmit={submitQuestion} noValidate>
                    <div className="pm-course-content-form-grid">
                        <AdminChoice id="question-kind" label="Question format" required value={questionInput.kind} options={choices('course_question_kind', questionInput.kind).filter(option=>['question','scenario'].includes(option.value))} onChange={next => setQuestionInput(old => ({ ...old, kind: next as QuestionInput['kind'] }))} error={questionErrors.kind}/>
                        {!selectedLesson ? <>
                        <AdminChoice id="question-lesson" label="Lesson assignment" value={questionInput.lesson_uid || 'shared'} options={[{value:'shared',label:'Shared curriculum topic'}, ...course.lessons.filter(lesson => lesson.uid && lesson.section_title && lesson.topic_title).map(lesson => ({value:lesson.uid!,label:lesson.title}))]} onChange={next => { const target = course.lessons.find(item => item.uid === next); setQuestionInput(old => ({...old, lesson_uid:target?.uid ?? null, revisit_section_order:null, ...(target ? {section_title:target.section_title!, topic_title:target.topic_title!} : {})})); }} error={questionErrors.lesson_uid}/>
                        <AdminChoice id="question-section" disabled={!!questionInput.lesson_uid} label="Curriculum section" required placeholder="Choose section" value={questionInput.section_title} options={sections} onChange={next => { const section = course.outline.find(item => item.title === next); setQuestionInput(old => ({ ...old, section_title: next, topic_title: section?.topics[0] ?? '' })); }} error={questionErrors.section_title}/>
                        <AdminChoice id="question-topic" disabled={!!questionInput.lesson_uid} label="Curriculum topic" required placeholder="Choose topic" value={questionInput.topic_title} options={topics.map(topic => ({ value: topic, label: topic }))} onChange={next => setQuestionInput(old => ({ ...old, topic_title: next }))} error={questionErrors.topic_title}/>
                        </> : <>{fieldError('lesson_uid')}{fieldError('section_title')}{fieldError('topic_title')}</>}
                        <AdminChoice id="question-difficulty" label="Difficulty" required value={questionInput.difficulty} options={choices('course_question_difficulty', questionInput.difficulty)} onChange={next => setQuestionInput(old => ({ ...old, difficulty: next as QuestionInput['difficulty'] }))} error={questionErrors.difficulty}/>
                        {questionInput.kind==='scenario'&&<><RichField label="Scenario text (optional)" className="pm-course-admin-wide" rows={4} maxLength={10000} value={questionInput.scenario_text ?? ''} onChange={e => setQuestionInput(old => ({...old, scenario_text:e.target.value}))}>{fieldError('scenario_text')}</RichField>
                        <label className="pm-admin-field pm-course-admin-wide"><span>Scenario video (optional direct HTTPS video URL)</span><input type="url" maxLength={2000} value={questionInput.scenario_video_url ?? ''} onChange={e => setQuestionInput(old => ({...old, scenario_video_url:e.target.value}))}/>{fieldError('scenario_video_url')}</label></>}
                        <RichField label="Question text" className="pm-course-admin-wide" rows={4} maxLength={10000} value={questionInput.prompt} onChange={e => setQuestionInput(old => ({ ...old, prompt: e.target.value }))}>{fieldError('prompt')}</RichField>
                        <QuestionAnswerFields questionTypes={dropdowns.question_type ?? []} id="question-answer" value={questionInput} onChange={patch=>setQuestionInput(old=>({...old,...patch}))} error={fieldError}/>
                        {!isChoiceQuestion(questionInput.question_type)&&<RichField label="Correct answer explanation" className="pm-course-admin-wide" rows={3} maxLength={10000} value={questionInput.explanation ?? ''} onChange={e => setQuestionInput(old => ({ ...old, explanation: e.target.value }))}>{fieldError('explanation')}</RichField>}
                        {!isChoiceQuestion(questionInput.question_type)&&<RichField label="Incorrect answer feedback (optional)" className="pm-course-admin-wide" rows={3} maxLength={10000} value={questionInput.incorrect_feedback ?? ''} onChange={e=>setQuestionInput(old=>({...old,incorrect_feedback:e.target.value}))}>{fieldError('incorrect_feedback')}</RichField>}
                    </div>
                    <div className="pm-course-content-form-actions">{canPublish && <label className="pm-course-admin-publish"><input type="checkbox" checked={questionInput.is_published} onChange={e => setQuestionInput(old => ({ ...old, is_published: e.target.checked }))}/><span><strong>Publish question</strong></span></label>}<button type="button" className="pm-admin-button" disabled={working} onClick={resetQuestion}>Cancel</button><button type="submit" disabled={working} className="pm-admin-button pm-admin-button-primary"><Save size={16}/>{questionBusy ? 'Saving…' : editingId ? 'Update question' : 'Save question'}</button></div>
                    {Object.entries(questionErrors).filter(([key]) => !key.startsWith("option_explanations") && !["code","question_type","options","kind","lesson_uid","section_title","topic_title","difficulty","scenario_text","scenario_video_url","prompt","options.A","options.B","options.C","options.D","correct_option","explanation","incorrect_feedback","revisit_section_order"].includes(key)).map(([key,message]) => <p key={key} className="pm-admin-error" role="alert">{message}</p>)}
                </form>}
                <form className={`pm-course-content-filters${selectedLesson?' is-lesson-scoped':''}`} onSubmit={applyFilters} role="search">
                    <label className="pm-admin-field"><span>Search</span><input type="search" placeholder="Question ID or text" value={search} disabled={working} onChange={e => setSearch(e.target.value)}/></label>
                    {!selectedLesson && <AdminChoice id="question-filter-section" label="Section" value={filterSection || '__all__'} options={[{ value: '__all__', label: 'All sections' }, ...sections]} onChange={next => setFilterSection(next === '__all__' ? '' : next)}/>}
                    <AdminChoice id="question-filter-kind" label="Type" disabled={working} value={filterType} options={[{ value: 'all', label: 'All types' }, ...choices('course_question_kind', filterType === 'all' ? undefined : filterType)]} onChange={setFilterType}/>
                    <button type="submit" className="pm-admin-button" disabled={working}><Search size={16}/> Filter</button>
                </form>
                {questions.data.length ? <ul className="pm-course-attachment-list">{questions.data.map(question => <li className="pm-course-attachment-row" key={question.id}>
                    <div className="pm-course-attachment-copy"><h3><Formatted text={question.prompt}/></h3><div className="pm-course-attachment-meta"><span>{(dropdowns.course_question_kind ?? []).find(item=>item.value===question.kind)?.label ?? question.kind}</span><span>{(dropdowns.course_question_difficulty ?? []).find(item=>item.value===question.difficulty)?.label ?? question.difficulty}</span>{!selectedLesson && <span>{question.section_title} / {question.topic_title}{question.lesson_uid ? ` / ${course.lessons.find(lesson=>lesson.uid===question.lesson_uid)?.title ?? 'Unlinked lesson'}` : ' / Shared topic'}</span>}</div><small className="pm-admin-meta">{(dropdowns.question_type ?? []).find(option=>option.value===(question.question_type??'single_choice'))?.label ?? questionTypeLabel(question.question_type)} · ID: {question.code}</small></div>
                    <div className="pm-course-attachment-actions"><span className={`pm-course-admin-status ${question.is_published?'is-published':''}`}>{question.is_published?'Published':'Draft'}</span><button className="pm-admin-button" type="button" disabled={working} onClick={()=>editQuestion(question)}>Edit</button>{canPublish && <button type="button" className="pm-admin-button" disabled={working} onClick={()=>updateQuestionStatus(question)}>{switching===question.id?'Updating…':question.is_published?'Unpublish':'Publish'}</button>}</div>
                </li>)}</ul> : <p className="pm-course-admin-empty"><BookOpen size={18}/>{filters.search || filters.section || filters.type!=='all'?'No matching questions. Try another filter.':'No questions yet. Add a question or import a workbook.'}</p>}
                <div className="pm-course-admin-pagination"><span>{questions.total === 0 ? 'No questions' : `${questions.from}–${questions.to} of ${questions.total}`}</span><LinkedPagination links={questions.links} label="Question pages" preserveState/></div>
            </section>
        </div> : <div className="pm-course-content-stack pm-course-resources-layout">
            {resourceFormOpen && <section className="pm-course-admin-section pm-course-resource-editor-panel pm-course-attachment-panel" id="course-resource-editor"><div className="pm-course-admin-heading"><div><h2>{editingResourceId ? 'Edit '+(tab==='references'?'reference':'resource') : 'Add '+(tab==='references'?'reference':'resource')}</h2><p>{selectedLesson?'Upload a document or add a reference link to this lesson.':'Attach documents or links to a specific lesson.'}</p></div></div>
                <form className="pm-course-content-resource-form" onSubmit={saveResource} noValidate>
                    {Object.entries(resourceErrors).filter(([key]) => !["title", "section_title", "lesson_uid", "kind", "url", "file", "description"].includes(key)).map(([key,message]) => <p key={key} className="pm-course-admin-wide pm-admin-error" role="alert">{message}</p>)}
                    <label className="pm-admin-field"><span>Resource title</span><input required maxLength={200} value={resourceInput.title} onChange={e => setResourceInput(old => ({ ...old, title: e.target.value }))}/>{resourceErrors.title && <small className="pm-admin-error">{resourceErrors.title}</small>}</label>
                    {(!selectedLesson||resourceHub) ? <AdminChoice id="resource-lesson" label="Lesson / lecture" required placeholder="Choose a lesson" value={resourceInput.lesson_uid} options={resourceLessons.map(lesson=>({value:lesson.uid!,label:`${lesson.section_title} / ${lesson.title}`}))} onChange={next=>{const target=resourceLessons.find(lesson=>lesson.uid===next);setResourceInput(old=>({...old,lesson_uid:next,section_title:target?.section_title??''}));}} error={resourceErrors.lesson_uid||resourceErrors.section_title}/> : <>{resourceErrors.section_title && <small className="pm-admin-error" role="alert">{resourceErrors.section_title}</small>}{resourceErrors.lesson_uid && <small className="pm-admin-error" role="alert">{resourceErrors.lesson_uid}</small>}</>}
                    <AdminChoice id="resource-kind" label="Resource type" required value={resourceInput.kind} options={[...choices('course_resource_kind',resourceInput.kind).filter(item=>item.value!=='reference'),{value:'reference',label:'Reference link'}]} onChange={next => { setResourceFile(null); setResourceInput(old => ({ ...old, kind: next as 'file' | 'link' | 'reference' })); }} error={resourceErrors.kind}/>
                    {resourceInput.kind === 'file' ? <div className="pm-course-admin-wide"><CourseFileUpload key={editingResourceId ?? 'new-resource'} label="Document" file={resourceFile} accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx" formats="PDF, Word, PowerPoint or Excel" maxMb={10} chooseLabel={editingResourceId ? 'Choose replacement document' : 'Choose document'} disabled={working||!canUpload} error={resourceErrors.file} onChange={file=>{setResourceFile(file);setResourceErrors(previous=>{const next={...previous};delete next.file;return next;});}}/></div> : <label className="pm-admin-field"><span>Resource URL</span><input type="url" placeholder="https://" value={resourceInput.url} onChange={e => setResourceInput(old => ({ ...old, url: e.target.value }))}/>{resourceErrors.url && <small className="pm-admin-error">{resourceErrors.url}</small>}</label>}
                    <RichField label="Description (optional)" className="pm-course-admin-wide" rows={2} maxLength={10000} value={resourceInput.description} onChange={e => setResourceInput(old => ({ ...old, description: e.target.value }))}>{resourceErrors.description && <small className="pm-admin-error">{resourceErrors.description}</small>}</RichField>
                    {resourceProgress !== null && <p className="pm-course-admin-wide" role="status">Uploading… {resourceProgress}%</p>}
                    <div className="pm-course-content-form-actions pm-course-admin-wide">{canPublish && <label className="pm-course-admin-publish"><input type="checkbox" checked={resourceInput.is_published} onChange={e => setResourceInput(old => ({ ...old, is_published: e.target.checked }))}/><span><strong>Publish resource</strong></span></label>}<button type="button" className="pm-admin-button" disabled={working} onClick={cancelResource}>Cancel</button><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={working || !resourceInput.lesson_uid || (resourceInput.kind === 'file' && !resourceFile && editingResourceId === null)}><Save size={16}/>{resourceBusy ? 'Saving…' : editingResourceId ? 'Save resource' : 'Add resource'}</button></div>
                </form>
            </section>}
            <section className="pm-course-admin-section pm-course-resource-list-panel pm-course-attachment-panel"><div className="pm-course-admin-heading"><div><h2>{tab==='references'?'References':resourceHub?'Resource library':selectedLesson ? 'Lesson resources' : 'Course resources'}</h2><p>{resources.total} {tab==='references'?'references':'resources'}</p></div><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={working||!resourceLessons.length} onClick={() => { if (resourceFormOpen) cancelResource(); else setResourceFormOpen(true); }}>{resourceFormOpen ? <X size={16}/> : <Plus size={16}/>} {resourceFormOpen ? 'Close form' : tab==='references'?'Add reference':'Add resource'}</button></div>
                {(resourceHub||!selectedLesson) && <AdminChoice id="resource-filter-lesson" label="Filter resources by lesson" value={initialLesson || 'all'} options={[{value:'all',label:'All course resources'}, ...resourceLessons.map(lesson => ({value:lesson.uid!,label:`${lesson.section_title} / ${lesson.title}`}))]} disabled={working} onChange={value => navigateTo({tab:tab==='references'?'references':'resources', ...(value === 'all' ? {} : {lesson:value})})}/>}
                {resources.data.length ? <ul className="pm-course-attachment-list">{resources.data.map(resource => <li className="pm-course-attachment-row" key={resource.id}>
                    <div className="pm-course-attachment-copy"><h3><FileText size={18}/>{resource.title}</h3><div className="pm-course-attachment-meta"><span>{(dropdowns.course_resource_kind ?? []).find(item=>item.value===resource.kind)?.label ?? resource.kind}</span>{(resourceHub||!selectedLesson) && <span>{resource.section_title} / {resource.lesson_uid ? course.lessons.find(lesson=>lesson.uid===resource.lesson_uid)?.title ?? 'Unlinked lesson' : 'Shared section'}</span>}</div>{(resource.description || resource.original_name || resource.url) && <p className="pm-admin-meta">{resource.description || resource.original_name || resource.url}</p>}</div>
                    <div className="pm-course-attachment-actions"><span className={`pm-course-admin-status ${resource.is_published?'is-published':''}`}>{resource.is_published?'Published':'Draft'}</span><button type="button" className="pm-admin-button" disabled={working} onClick={()=>editResource(resource)}>Edit</button>{canPublish && <button type="button" className="pm-admin-button" disabled={working} onClick={()=>updateResourceStatus(resource)}>{switching===resource.id?'Updating…':resource.is_published?'Unpublish':'Publish'}</button>}</div>
                </li>)}</ul> : <p className="pm-course-admin-empty"><FileText size={18}/> {tab==='references'?'No references yet. Add a source link.':'No resources yet. Add a document or supplementary link.'}</p>}
                {resources.total > 0 && <div className="pm-course-admin-pagination"><span>{resources.from}–{resources.to} of {resources.total}</span><LinkedPagination links={resources.links} label="Resource pages" preserveState/></div>}
            </section>
        </div>}
    </div>;
}
