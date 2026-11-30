import { Head, Link, router } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, ExternalLink, ImagePlus, Plus, Save, Trash2, Upload } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { ImportSteps, importRequest, importRoot, type ImportDraft, type ImportErrors } from '@/components/admin/learning/CourseImportWorkflow';
import { LessonFormatField } from '@/components/admin/learning/LessonFormatField';
import { DraftLessonPreview } from '@/components/admin/learning/DraftLessonPreview';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { LessonKnowledgeChecks, LessonReferenceLinks, type KnowledgeCheckInput, type ReferenceLinkInput } from '@/components/admin/learning/LessonKnowledgeChecks';

type Section = { title: string; topics: string[]; summary?: string };
export type Lesson = { reading_sections?: {heading:string;body:string}[]; uid?: string; section_title?: string; topic_title?: string; title: string; body: string; video_url?: string; takeaway?: string; when_to_apply?: string; example?: string; application?: string; references?: string; faq?: QAPair[]; cue_cards?: QAPair[]; learning_outcome?: string; reading_heading?: string; read_minutes?: number | null; video_seconds?: number | null; transcript?: string; knowledge_checks?: KnowledgeCheckInput[]; reference_links?: ReferenceLinkInput[] };
type QAPair = { question: string; answer: string };
type Presentation = { audience?:string; language?:string; source_attribution?:string | null; course_note?:string | null; type: string; tags: string[]; provider_name: string; provider_description: string; faq: QAPair[]; practice_examples: QAPair[] };
const defaultPresentation: Presentation = { type: 'Professional development', tags: [], provider_name: 'PMWaypoint by ITQAN', provider_description: 'Project management learning and exam preparation resources.', faq: [], practice_examples: [] };
type ExistingCourse = {
    id: number; title: string; summary: string; overview: string; category: string | null;
    level: string; minutes: number;
    thumbnail: number; coverUrl?: string | null; accessTier: 'free' | 'paid' | 'pro' | null;
    objectives: string[]; outline: Section[]; lessons: Lesson[]; isPublished: boolean; certificateEnabled: boolean; presentation: Presentation; sortOrder: number; practiceEnabled: boolean; practiceQuestionCount: number; practiceDurationMinutes: number;
};
type CourseInput = {
    title: string; summary: string; overview: string; category: string;
    level: ExistingCourse['level']; minutes: number;
    access_tier: Exclude<ExistingCourse['accessTier'], null> | ''; is_published: boolean; certificate_enabled: boolean;
    objectives: string[]; outline: Section[]; lessons: Lesson[]; presentation: Presentation; sort_order: number; practice_enabled: boolean; practice_question_count: number; practice_duration_minutes: number;
};
const defaults: CourseInput = {
    title: '', summary: '', overview: '', category: '', level: '', minutes: 120,
    access_tier: '' as CourseInput['access_tier'], is_published: false, certificate_enabled: false, presentation: defaultPresentation, sort_order: 999, practice_enabled: false, practice_question_count: 10, practice_duration_minutes: 15,
    objectives: [''], outline: [{ title: '', topics: [''] }], lessons: [{ title: '', body: '' }],
};
type DropdownOption = { value: string; label: string };
type Dropdowns = Record<string, DropdownOption[]>;

const reviewTabs = ['Lesson details', 'Reading', 'Key takeaways', 'Cue cards', 'Knowledge check', 'References'] as const;
type ReviewTab = typeof reviewTabs[number];
export default function LearningCourseEditor({ course, dropdowns, bulkReview }: { course: ExistingCourse | null; dropdowns: Dropdowns; bulkReview?: {revision:string;drafts:ImportDraft[];sourceIds?:Record<string,{lessonId:string;moduleId:string}>} }) {
    const [value, setValue] = useState<CourseInput>(() => course ? {
        title: course.title, summary: course.summary, overview: course.overview,
        category: course.category ?? '', level: course.level, minutes: course.minutes,
        access_tier: course.accessTier ?? '', is_published: course.isPublished, certificate_enabled: course.certificateEnabled, presentation: course.presentation ?? defaultPresentation, sort_order: course.sortOrder ?? 999, practice_enabled: course.practiceEnabled ?? false, practice_question_count: course.practiceQuestionCount ?? 10, practice_duration_minutes: course.practiceDurationMinutes ?? 15,
        objectives: course.objectives?.length ? course.objectives : [''],
        outline: course.outline?.length ? course.outline : [{ title: '', topics: [''] }],
        lessons: course.lessons?.length ? course.lessons : [{ title: '', body: '' }],
    } : {
        ...defaults,
        category: dropdowns.course_category?.[0]?.value ?? '',
        level: dropdowns.course_level?.[0]?.value ?? '',
        access_tier: (dropdowns.course_access?.[0]?.value ?? '') as CourseInput['access_tier'],
    });
    const [cover, setCover] = useState<File | null>(null);
    const [coverPreview, setCoverPreview] = useState<string | null>(null);
    const [savedCover, setSavedCover] = useState(course?.coverUrl ?? null);
    useEffect(() => {
        if (!cover) { setCoverPreview(null); return; }
        const url = URL.createObjectURL(cover);
        setCoverPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [cover]);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const formRef = useRef<HTMLFormElement>(null);
    const scrollToError = useRef(false);
    const [unboundErrorKeys, setUnboundErrorKeys] = useState<string[]>([]);
    const isEditing = !!course;
    const [selectedLesson, setSelectedLesson] = useState<number | null>(bulkReview ? 0 : null);
    const [reviewTab, setReviewTab] = useState<ReviewTab>('Lesson details');
    // Show each validation message once. Hidden-tab or request errors have a
    // fallback near the save actions; visible field errors stay beside fields.
    useLayoutEffect(() => {
        const form = formRef.current;
        if (!form) return;
        const keys = Object.keys(errors);
        const inline = keys.length ? Array.from(form.querySelectorAll<HTMLElement>('[data-course-error]')) : [];
        const rendered = new Set(inline.map(element => element.dataset.courseError));
        const remaining = keys.filter(key => !rendered.has(key));
        setUnboundErrorKeys(previous => previous.length === remaining.length && previous.every((key, index) => key === remaining[index]) ? previous : remaining);
        if (scrollToError.current) {
            scrollToError.current = false;
            const target = inline.find(element => element.getClientRects().length);
            if (target) target.scrollIntoView({ block: 'center' });
            else if (remaining.length) requestAnimationFrame(() => form.querySelector<HTMLElement>('[data-course-error-fallback]')?.scrollIntoView({ block: 'center' }));
        }
    }, [errors, selectedLesson, reviewTab, value]);
    const [revision, setRevision] = useState(bulkReview?.revision ?? '');
    const [saved, setSaved] = useState('');
    const [preview, setPreview] = useState(false);
    const [videoRequested, setVideoRequested] = useState<Record<string,boolean>>({});
    const reviewLock = useRef(false);
    const serializedValue = bulkReview ? JSON.stringify(value) : '';
    const savedValue = useRef(serializedValue);
    const dirty = !!bulkReview && (serializedValue !== savedValue.current || !!cover);
    const ReviewGrid = bulkReview ? 'div' : Fragment;
    const ReviewFields = bulkReview ? 'fieldset' : Fragment;
    useEffect(() => {
        if (!bulkReview || !dirty) return;
        const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
        const off = router.on('before', () => reviewLock.current || window.confirm('Leave this draft without saving your changes?'));
        window.addEventListener('beforeunload', beforeUnload);
        return () => { off(); window.removeEventListener('beforeunload', beforeUnload); };
    }, [bulkReview, dirty]);
    const showTab = (tab:ReviewTab) => !bulkReview || reviewTab === tab;
    const reorderLesson = (index:number, position:number) => {
        const original = value.lessons[index];
        const positions = value.lessons.flatMap((lesson,i)=>lesson.section_title===original.section_title?[i]:[]);
        if (!Number.isInteger(position) || position<1 || position>positions.length) return;
        const reordered = positions.map(i=>value.lessons[i]);
        reordered.splice(positions.indexOf(index),1); reordered.splice(position-1,0,original);
        const lessons = value.lessons.slice(); positions.forEach((i,n)=>{lessons[i]=reordered[n];});
        setValue(old=>({...old,lessons,outline:old.outline.map(section=>section.title===original.section_title && reordered.length===section.topics.length && new Set(reordered.map(lesson=>lesson.topic_title)).size===section.topics.length && reordered.every(lesson=>section.topics.includes(lesson.topic_title??'')) ? {...section,topics:reordered.map(lesson=>lesson.topic_title!)} : section)}));
        setSelectedLesson(positions[position-1]);
    };
    const switchLesson = (index:number|null) => { setSelectedLesson(index); setReviewTab('Lesson details'); setSaved(''); };
    const reviewSave = async (finalize:boolean) => {
        if (!course || reviewLock.current) return;
        const missingVideo = Object.entries(videoRequested).find(([index,requested]) => requested && !value.lessons.find(lesson=>lesson.uid===index)?.video_url?.trim());
        if (missingVideo) { setSelectedLesson(value.lessons.findIndex(lesson=>lesson.uid===missingVideo[0])); setReviewTab('Lesson details'); scrollToError.current = true; setErrors({[`lessons.${value.lessons.findIndex(lesson=>lesson.uid===missingVideo[0])}.video_url`]:'Enter a video URL or select Reading only.'}); return; }
        reviewLock.current = true; setBusy(true); setErrors({}); setSaved('');
        const form = new FormData();
        form.append('course_payload', JSON.stringify({...value,category:value.category || null,access_tier:value.access_tier || null,is_published:false,presentation:{...value.presentation,tags:value.presentation.tags.map(tag=>tag.trim()).filter(Boolean)}}));
        form.append('revision', revision); form.append('finalize', finalize?'1':'0');
        if(cover)form.append('cover_image',cover);
        try {
            const result = await importRequest<{revision:string;url:string|null;coverUrl:string|null}>(`${importRoot}/${course.id}/review`,form);
            savedValue.current=JSON.stringify(value); setRevision(result.revision); setSavedCover(result.coverUrl); setCover(null); setSaved('Draft saved.');
            if(result.url) router.visit(result.url, {onFinish:()=>{reviewLock.current=false;setBusy(false);}});
            else {reviewLock.current=false;setBusy(false); }
        } catch(error) {
            const next = error as ImportErrors; scrollToError.current = true; setErrors(next); const key=Object.keys(next).find(k=>/^lessons\.\d+/.test(k));
            if(key){const [,index,field]=key.split('.');setSelectedLesson(Number(index));setReviewTab(field==='knowledge_checks'?'Knowledge check':field==='cue_cards'?'Cue cards':field==='reading_sections'||field==='body'||field==='reading_heading'?'Reading':field==='reference_links'||field==='references'?'References':['takeaway','when_to_apply','example','application'].includes(field)?'Key takeaways':'Lesson details');}
            else if(Object.keys(next).some(k=>/^(title|summary|overview|category|outline|presentation|objectives|level|access_tier|cover_image|minutes|practice)/.test(k)))setSelectedLesson(null);
            reviewLock.current=false;setBusy(false);
        }
    };
    const update = <K extends keyof CourseInput>(key: K, fieldValue: CourseInput[K]) => setValue(old => ({ ...old, [key]: fieldValue }));
    const setPresentation = <K extends keyof Presentation>(key: K, next: Presentation[K]) => setValue(old => ({ ...old, presentation: { ...old.presentation, [key]: next } }));
    const setObjective = (index: number, text: string) => update('objectives', value.objectives.map((item, i) => i === index ? text : item));
    const setSection = (index: number, patch: Partial<Section>) => setValue(old => {
        const original = old.outline[index];
        return { ...old, outline: old.outline.map((item, i) => i === index ? { ...item, ...patch } : item), lessons: old.lessons.map(lesson => lesson.section_title === original.title && original.title ? { ...lesson, section_title: patch.title ?? original.title, topic_title: patch.topics && !patch.topics.includes(lesson.topic_title ?? '') ? '' : lesson.topic_title } : lesson) };
    });
    const setLesson = (index: number, patch: Partial<Lesson>) => update('lessons', value.lessons.map((item, i) => i === index ? { ...item, ...patch } : item));
    const setReadingSections = (index: number, reading_sections: NonNullable<Lesson['reading_sections']>) => setLesson(index, {reading_sections, body:reading_sections.map(section => `${section.heading}\n${section.body}`).join('\n\n')});
    const save = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault(); if (busy) return;
        if (bulkReview) { void reviewSave(false); return; }
        setBusy(true); setErrors({});
        const url = isEditing ? `/admin/learning/courses/${course.id}` : '/admin/learning/courses';
        // Multipart POST with method spoofing ensures PHP reads the cover upload on edit.
        router.post(url, { course_payload: JSON.stringify({ ...value, category: value.category || null, access_tier: value.access_tier || null, presentation: { ...value.presentation, tags: value.presentation.tags.map(tag => tag.trim()).filter(Boolean) } }), cover_image: cover || undefined, ...(isEditing ? { _method: 'PUT' } : {}) }, {
            forceFormData: true,
            onError: next => { scrollToError.current = true; setErrors(next); },
            onFinish: () => setBusy(false),
        });
    };
    const optionalClassification = !!bulkReview || (!!course && !value.is_published && !course.isPublished && (course.category === null || course.accessTier === null));
    const fieldError = (key: string) => errors[key] ? <small className="pm-admin-error" role="alert" id={`${key}-error`} data-course-error={key}>{errors[key]}</small> : null;

    return <AdminLayout active={bulkReview ? importRoot : "/admin/learning/courses"} title={bulkReview ? 'Review course draft' : isEditing ? 'Edit course' : 'Add course'} subtitle={bulkReview ? 'Import a workbook, review the content and finalize your course.' : 'Manage the course details, curriculum, and access.'} breadcrumb={bulkReview ? ['PMWaypoint','Administration','Courses','Bulk upload'] : undefined} headingAction={bulkReview ? <span className="pm-import-badge">Draft</span> : undefined}>
        <Head title={`${bulkReview ? 'Review course draft' : isEditing ? 'Edit' : 'Add'} Course | PMWaypoint Admin`}/>
        {!bulkReview && <div className="pm-course-admin-heading pm-course-admin-editor-head">
            <Link href="/admin/learning/courses" className="pm-admin-button"><ArrowLeft size={17}/> Back to courses</Link>
            {!course && <Link href="/admin/learning/courses/import" className="pm-admin-button pm-admin-button-quiet"><Upload size={17}/> Bulk import</Link>}
            {course && <><Link href={`/admin/learning/courses/${course.id}/content`} className="pm-admin-button pm-admin-button-primary">Questions & resources</Link><Link href={`/admin/learning/courses/${course.id}/reviews`} className="pm-admin-button">Moderate reviews</Link></>}
        </div>}
        {bulkReview && <ImportSteps step={3}/>}
        <ReviewGrid {...(bulkReview ? {className:"pm-import-review-grid"} : {})}>
        {bulkReview && <aside className="pm-admin-panel pm-import-outline"><h2>Course outline</h2>{bulkReview.drafts.length>1 && <AdminChoice id="bulk-review-course" label="Draft course" value={String(course?.id ?? '')} disabled={busy} options={bulkReview.drafts.map(draft=>({value:String(draft.id),label:draft.title}))} onChange={next=>router.visit(`${importRoot}/${next}/review`)}/>}<button type="button" className={`pm-admin-button pm-admin-button-quiet ${selectedLesson===null?'is-selected':''}`} onClick={()=>switchLesson(null)}>Course details &amp; modules</button>{value.outline.map((section,si)=><div key={si} className="pm-import-outline-group"><h3>{section.title}</h3>{value.lessons.map((lesson,index)=>lesson.section_title===section.title?<button key={lesson.uid??index} type="button" aria-current={selectedLesson===index?'true':undefined} className={`pm-admin-button pm-admin-button-quiet ${selectedLesson===index?'is-selected':''}`} onClick={()=>switchLesson(index)}>{value.lessons.slice(0,index+1).filter(item=>item.section_title===section.title).length}. {lesson.title}</button>:null)}</div>)}{value.lessons.map((lesson,index)=>!value.outline.some(section=>section.title===lesson.section_title)?<button type="button" key={lesson.uid??index} className="pm-admin-button pm-admin-button-quiet" onClick={()=>switchLesson(index)}>{index+1}. {lesson.title}</button>:null)}</aside>}
        <form ref={formRef} className={`pm-course-admin-editor${bulkReview?' pm-admin-panel pm-import-editor':''}`} onSubmit={save} noValidate>
            {bulkReview && <div className="pm-import-heading"><h2>{selectedLesson===null?'Course details & modules':value.lessons[selectedLesson]?.title}</h2>{selectedLesson!==null&&<button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={()=>setPreview(true)}>Preview lesson <ExternalLink size={15}/></button>}</div>}
            {bulkReview && selectedLesson!==null && <nav className="pm-import-review-tabs" aria-label="Lesson editing sections">{reviewTabs.map(tab=><button type="button" key={tab} className={`pm-admin-button pm-admin-button-quiet ${reviewTab===tab?'is-selected':''}`} aria-pressed={reviewTab===tab} onClick={()=>{setReviewTab(tab);setSaved('');}}>{tab}</button>)}</nav>}
            <ReviewFields {...(bulkReview ? {disabled:busy,className:"pm-import-fields"} : {})}>
            {!bulkReview && <nav className="pm-admin-panel pm-course-editor-nav" aria-label="Course editing sections">{[['course-info','Course information'], ['course-details','Additional course details'], ['course-objectives','Learning objectives'], ['course-outline','Curriculum'], ['course-lessons','Lessons & lectures'], ['course-provider','Provider'], ['course-faq','Q&A'], ['course-practice_examples','Practice examples'], ['course-practice-settings','Practice settings'], ['course-publication','Publication']].map(([id,label]) => <a key={id} className="pm-admin-button" href={`#${id}`}>{label}</a>)}</nav>}
            {(!bulkReview || selectedLesson===null) && <>
            <section id="course-info" className="pm-admin-panel pm-course-admin-section">
                <div className="pm-course-admin-section-heading"><h2>Course information</h2><p>Manage the course summary and full course description.</p>{optionalClassification && <p>Category and membership access can be set later, before publishing.</p>}</div>
                <div className="pm-course-admin-fields">
                    <label className="pm-admin-field pm-course-admin-wide"><span>Course title</span><input required maxLength={180} value={value.title} onChange={e => update('title', e.target.value)}/>{fieldError('title')}</label>
                    <label className="pm-admin-field pm-course-admin-wide">
                        <span>Course summary</span>
                        <textarea required rows={3} maxLength={500} value={value.summary} onChange={e => update('summary', e.target.value)} placeholder="Briefly describe what learners will gain." aria-describedby="course-summary-hint" aria-invalid={!!errors.summary}/>
                        <small id="course-summary-hint" className="pm-admin-hint">Shown on course cards and in the course header. Maximum 500 characters. Cards display up to four lines. {Array.from(value.summary).length}/500</small>
                        {fieldError('summary')}
                    </label>
                    <label className="pm-admin-field pm-course-admin-wide">
                        <span>About this course</span>
                        <textarea required rows={7} maxLength={10000} value={value.overview} onChange={e => update('overview', e.target.value)} placeholder="Explain the course content, approach and benefits in detail." aria-describedby="course-overview-hint" aria-invalid={!!errors.overview}/>
                        <small id="course-overview-hint" className="pm-admin-hint">Shown in About this course on the course details page. Up to 10,000 characters; paragraphs are preserved.</small>
                        {fieldError('overview')}
                    </label>
                    <AdminChoice id="course-category" label="Category" required={!optionalClassification} clearable={optionalClassification} value={value.category} options={dropdowns.course_category ?? []} onChange={next => update('category', next)} error={errors.category} errorKey="category"/>
                    <AdminChoice id="course-type" label="Course type" required value={value.presentation.type} options={['Professional development', 'Certification preparation'].map(value => ({value, label: value}))} onChange={next => setPresentation('type', next)} error={errors['presentation.type']} errorKey={'presentation.type'}/>
                    <AdminChoice id="course-level" label="Level" required value={value.level} options={dropdowns.course_level ?? []} onChange={next => update('level', next)} error={errors.level} errorKey="level"/>
                    <label className="pm-admin-field"><span>Estimated study time (minutes)</span><input type="number" required min={1} max={100000} value={value.minutes} onChange={e => update('minutes', Number(e.target.value))}/>{fieldError('minutes')}</label>
                    <AdminChoice id="course-access" label="Membership access" required={!optionalClassification} clearable={optionalClassification} value={value.access_tier} options={(dropdowns.course_access ?? []).filter(item => ['free','paid','pro'].includes(item.value))} onChange={next => update('access_tier', next as CourseInput['access_tier'])} error={errors.access_tier} errorKey="access_tier"/>
                    <label className="pm-admin-field"><span>Catalog order (lower appears first)</span><input type="number" min={0} max={100000} value={value.sort_order} onChange={e => update('sort_order', Number(e.target.value))}/>{fieldError('sort_order')}</label>
                    <div className="pm-course-admin-wide"><label className="pm-course-admin-publish"><input type="checkbox" checked={value.certificate_enabled} onChange={e => update('certificate_enabled', e.target.checked)}/><span><strong>Provide certificate after course completion</strong><small>Automatically issue one certificate when a member completes every lesson. Turning this off does not revoke certificates already earned.</small></span></label>{fieldError('certificate_enabled')}</div>
                    <div className="pm-course-cover-control pm-course-admin-wide">
                        <div className="pm-course-admin-cover-preview"><img src={coverPreview || (bulkReview?savedCover:course?.coverUrl) || `/images/learning/course-${course?.thumbnail ?? 1}.webp`} alt="Course cover preview"/></div>
                        <div className="pm-course-cover-actions"><strong>Course cover image</strong><label className="pm-admin-button pm-admin-button-quiet"><ImagePlus size={17}/>{cover ? 'Choose another image' : course?.coverUrl ? 'Replace image' : 'Upload custom cover'}<input type="file" accept="image/jpeg,image/png,image/webp" className="pm-course-cover-input" onChange={e => setCover(e.target.files?.[0] ?? null)}/></label>{cover && <><small>{cover.name}</small><button type="button" className="pm-admin-button" onClick={() => setCover(null)}>Cancel selection</button></>}<small>JPG, PNG or WebP · up to 3 MB</small>{fieldError('cover_image')}</div>
                    </div>
                    <label className="pm-admin-field pm-course-admin-wide"><span>Additional topic tags (one per line, optional)</span><textarea rows={3} value={value.presentation.tags.join('\n')} onChange={e => setPresentation('tags', e.target.value.split('\n'))}/>{fieldError('presentation.tags')}{value.presentation.tags.map((_, i) => fieldError(`presentation.tags.${i}`))}</label>
                </div>
            </section>
            <section className="pm-admin-panel pm-course-admin-section" id="course-details">
                <div className="pm-course-admin-section-heading"><h2>Additional course details</h2></div>
                <div className="pm-course-admin-fields">
                    <label className="pm-admin-field"><span>Who it’s for (optional)</span><textarea rows={3} maxLength={1000} value={value.presentation.audience ?? ''} onChange={e=>setPresentation('audience',e.target.value)}/>{fieldError('presentation.audience')}</label>
                    <label className="pm-admin-field"><span>Course language (optional)</span><input maxLength={50} value={value.presentation.language ?? ''} onChange={e=>setPresentation('language',e.target.value)} placeholder="e.g. English"/>{fieldError('presentation.language')}</label>
                    <label className="pm-admin-field pm-course-admin-wide"><span>Reference (optional)</span><textarea rows={3} maxLength={3000} value={value.presentation.source_attribution ?? ''} onChange={e=>setPresentation('source_attribution',e.target.value)} placeholder="Source, author, edition, reference URL or license"/>{fieldError('presentation.source_attribution')}</label>
                    <label className="pm-admin-field pm-course-admin-wide"><span>Course note (optional)</span><textarea rows={3} maxLength={3000} value={value.presentation.course_note ?? ''} onChange={e=>setPresentation('course_note',e.target.value)} placeholder="Additional notes or disclaimers about the course"/>{fieldError('presentation.course_note')}</label>
                </div>
            </section>
            <section id="course-objectives" className="pm-admin-panel pm-course-admin-section">
                <div className="pm-course-admin-section-heading"><h2>Learning objectives</h2><p>What learners will be able to do after the course.</p></div>
                <div className="pm-course-admin-repeater">{value.objectives.map((objective, index) => <div className="pm-course-admin-repeat-line" key={index}>
                    <label className="pm-admin-field"><span>Objective {index + 1}</span><input required maxLength={300} value={objective} onChange={e => setObjective(index, e.target.value)}/>{fieldError(`objectives.${index}`)}</label>
                    <button type="button" title="Remove objective" aria-label={`Remove objective ${index + 1}`} className="pm-course-admin-remove" disabled={value.objectives.length === 1} onClick={() => update('objectives', value.objectives.filter((_, i) => i !== index))}><Trash2 size={17}/></button>
                </div>)}</div>
                {fieldError('objectives')}
                <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={value.objectives.length >= 30} onClick={() => update('objectives', [...value.objectives, ''])}><Plus size={16}/> Add objective</button>
            </section>
            <section id="course-outline" className="pm-admin-panel pm-course-admin-section">
                <div className="pm-course-admin-section-heading"><h2>Course curriculum</h2><p>Public section headings and topics displayed in the course outline.</p></div>
                <div className="pm-course-admin-repeater">{value.outline.map((section, index) => <div className="pm-course-admin-repeat-card" key={index}>
                    <div className="pm-course-admin-repeat-card-head"><strong>Section {index + 1}</strong><button type="button" className="pm-course-admin-remove" disabled={value.outline.length === 1} onClick={() => update('outline', value.outline.filter((_, i) => i !== index))}><Trash2 size={16}/> Remove section</button></div>
                    <label className="pm-admin-field"><span>Section title</span><input required maxLength={200} value={section.title} onChange={e => setSection(index, { title: e.target.value })}/>{fieldError(`outline.${index}.title`)}</label>
                    <label className="pm-admin-field"><span>Module summary (optional)</span><textarea rows={2} maxLength={2000} value={section.summary ?? ''} onChange={e => setSection(index, {summary:e.target.value})}/>{fieldError(`outline.${index}.summary`)}</label>
                    {section.topics.map((topic, topicIndex) => <div className="pm-course-admin-repeat-line" key={topicIndex}>
                        <label className="pm-admin-field"><span>Topic {topicIndex + 1}</span><input required maxLength={200} value={topic} onChange={e => setSection(index, { topics: section.topics.map((t, i) => i === topicIndex ? e.target.value : t) })}/>{fieldError(`outline.${index}.topics.${topicIndex}`)}</label>
                        <button type="button" className="pm-course-admin-remove" aria-label={`Remove topic ${topicIndex + 1}`} disabled={section.topics.length === 1} onClick={() => setSection(index, { topics: section.topics.filter((_, i) => i !== topicIndex) })}><Trash2 size={16}/></button>
                    </div>)}
                    <button type="button" className="pm-admin-button" disabled={section.topics.length >= 40} onClick={() => setSection(index, { topics: [...section.topics, ''] })}><Plus size={16}/> Add topic</button>
                </div>)}</div>
                {fieldError('outline')}
                <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={value.outline.length >= 40} onClick={() => update('outline', [...value.outline, { title: '', topics: [''] }])}><Plus size={16}/> Add section</button>
            </section>
            </>}
            {(!bulkReview || selectedLesson!==null) && <section id="course-lessons" className="pm-admin-panel pm-course-admin-section">
                {!bulkReview && <div className="pm-course-admin-section-heading"><h2>Lessons & lectures</h2><p>Connect each lesson to its curriculum topic. Add reading, optional video, cue cards, knowledge checks and references here. Manage existing questions and upload documents after saving.</p></div>}
                <div className="pm-course-admin-repeater">{value.lessons.map((lesson, index) => bulkReview && index!==selectedLesson ? null : <div className="pm-course-admin-repeat-card" key={index}>
                    <div className="pm-course-admin-repeat-card-head"><strong>{bulkReview?`${index+1}. ${lesson.title}`:`Lesson ${index+1}`}</strong>{!bulkReview && <><div className="pm-course-admin-row-actions"><button type="button" className="pm-admin-button" disabled={index===0} onClick={() => { const lessons = [...value.lessons]; [lessons[index-1], lessons[index]] = [lessons[index], lessons[index-1]]; update('lessons', lessons); }}>Move up</button><button type="button" className="pm-admin-button" disabled={index===value.lessons.length-1} onClick={() => { const lessons = [...value.lessons]; [lessons[index+1], lessons[index]] = [lessons[index], lessons[index+1]]; update('lessons', lessons); }}>Move down</button><button type="button" className="pm-course-admin-remove" disabled={value.lessons.length === 1} onClick={() => update('lessons', value.lessons.filter((_, i) => i !== index))}><Trash2 size={16}/> Remove lesson</button></div></>}</div>
                    {showTab('Lesson details') && <>
                    <label className="pm-admin-field"><span>Lesson title</span><input required maxLength={200} value={lesson.title} onChange={e => setLesson(index, { title: e.target.value })}/>{fieldError(`lessons.${index}.title`)}</label>
                    <div className="pm-course-admin-fields">
                        <AdminChoice id={`lesson-section-${index}`} label="Curriculum section" clearable value={lesson.section_title ?? ''} options={value.outline.filter(item => item.title.trim()).map(item => ({value: item.title, label: item.title}))} onChange={next => setLesson(index, {section_title: next, topic_title: ''})} error={errors[`lessons.${index}.section_title`]} errorKey={`lessons.${index}.section_title`}/>
                        <AdminChoice id={`lesson-topic-${index}`} label="Curriculum topic" value={lesson.topic_title ?? ''} disabled={!lesson.section_title} options={[...new Set(value.outline.find(item => item.title === lesson.section_title)?.topics.filter(topic => topic.trim()) ?? [])].map(value => ({value, label: value}))} onChange={next => setLesson(index, {topic_title: next})} error={errors[`lessons.${index}.topic_title`]} errorKey={`lessons.${index}.topic_title`}/>
                    </div>
                    {!bulkReview && course && lesson.uid && <div className="pm-course-admin-row-actions"><Link className="pm-admin-button pm-admin-button-quiet" href={`/admin/learning/courses/${course.id}/content?tab=resources&lesson=${encodeURIComponent(lesson.uid)}`}>Manage lesson documents</Link>{lesson.section_title && lesson.topic_title && <Link className="pm-admin-button pm-admin-button-quiet" href={`/admin/learning/courses/${course.id}/content?tab=questions&lesson=${encodeURIComponent(lesson.uid)}`}>Manage lesson questions</Link>}</div>}
                    </>}
                    {showTab('Reading') && <>
                    {bulkReview && <label className="pm-admin-field"><span>Reading heading (optional)</span><input value={lesson.reading_heading??''} maxLength={200} onChange={e=>setLesson(index,{reading_heading:e.target.value})}/>{fieldError(`lessons.${index}.reading_heading`)}</label>}
                    {lesson.reading_sections ? <div className="pm-course-admin-repeat-card"><h3 className="pm-admin-subheading">Reading sections</h3>{lesson.reading_sections.map((part, pi) => <div className="pm-course-admin-repeat-card" key={pi}><strong>Reading section {pi+1}</strong><label className="pm-admin-field"><span>Heading</span><input maxLength={200} value={part.heading} onChange={e=>setReadingSections(index,lesson.reading_sections!.map((item,i)=>i===pi?{...item,heading:e.target.value}:item))}/>{fieldError(`lessons.${index}.reading_sections.${pi}.heading`)}</label><label className="pm-admin-field"><span>Reading content</span><textarea rows={5} maxLength={20000} value={part.body} onChange={e=>setReadingSections(index,lesson.reading_sections!.map((item,i)=>i===pi?{...item,body:e.target.value}:item))}/>{fieldError(`lessons.${index}.reading_sections.${pi}.body`)}</label>{lesson.reading_sections!.length>1 && (!course || bulkReview || pi===lesson.reading_sections!.length-1) && <button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={()=>{const reading_sections=lesson.reading_sections!.filter((_,i)=>i!==pi);setLesson(index,{reading_sections,body:reading_sections.map(section=>`${section.heading}\n${section.body}`).join('\n\n'),knowledge_checks:lesson.knowledge_checks?.map(q=>({...q,revisit_section_order:q.revisit_section_order===pi+1?null:q.revisit_section_order && q.revisit_section_order>pi+1?q.revisit_section_order-1:q.revisit_section_order}))});}}>Remove section</button>}</div>)}<button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={lesson.reading_sections.length>=40} onClick={()=>setReadingSections(index,[...lesson.reading_sections!,{heading:'',body:''}])}>Add reading section</button>{fieldError(`lessons.${index}.reading_sections`)}{fieldError(`lessons.${index}.body`)}</div> : <><label className="pm-admin-field"><span>Study material</span><textarea required rows={5} maxLength={20000} value={lesson.body} onChange={e => setLesson(index, { body: e.target.value })}/>{fieldError(`lessons.${index}.body`)}</label>
                    <button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={()=>setReadingSections(index,[{heading:lesson.reading_heading || lesson.title,body:lesson.body}])}>Use structured reading sections</button></>}
                    </>}
                    {showTab('Lesson details') && <>
                    {bulkReview && <><AdminChoice id={`lesson-type-${index}`} label="Lesson type" value={lesson.video_url||videoRequested[lesson.uid??String(index)]?'mixed':'reading'} options={[{value:'reading',label:'Reading only'},{value:'mixed',label:'Video & reading'}]} onChange={next=>{setVideoRequested(old=>({...old,[lesson.uid??String(index)]:next==='mixed'}));if(next==='reading')setLesson(index,{video_url:'',video_seconds:null,transcript:''});}}/><label className="pm-admin-field"><span>Reading time in minutes</span><input type="number" min={1} max={600} value={lesson.read_minutes??''} onChange={e=>setLesson(index,{read_minutes:e.target.value?Number(e.target.value):null})}/>{fieldError(`lessons.${index}.read_minutes`)}</label><LessonFormatField label="Lesson learning outcomes" value={lesson.learning_outcome??''} maxLength={1000} rows={3} onChange={learning_outcome=>setLesson(index,{learning_outcome})} error={errors[`lessons.${index}.learning_outcome`]} errorKey={`lessons.${index}.learning_outcome`}/><details className="pm-import-details" open><summary>Video and transcript</summary><label className="pm-admin-field"><span>Video URL</span><input type="url" value={lesson.video_url??''} maxLength={2000} onChange={e=>setLesson(index,{video_url:e.target.value})}/>{fieldError(`lessons.${index}.video_url`)}</label><label className="pm-admin-field"><span>Video duration in seconds</span><input type="number" min={1} max={86400} value={lesson.video_seconds??''} onChange={e=>setLesson(index,{video_seconds:e.target.value?Number(e.target.value):null})}/>{fieldError(`lessons.${index}.video_seconds`)}</label><LessonFormatField label="Transcript" value={lesson.transcript??''} rows={4} maxLength={20000} onChange={transcript=>setLesson(index,{transcript})} error={errors[`lessons.${index}.transcript`]} errorKey={`lessons.${index}.transcript`}/></details><details className="pm-import-details" open><summary>Record IDs and order</summary><label className="pm-admin-field"><span>Lesson ID</span><input readOnly value={bulkReview.sourceIds?.[lesson.uid??'']?.lessonId??lesson.uid??''}/></label><label className="pm-admin-field"><span>Module ID</span><input readOnly value={bulkReview.sourceIds?.[lesson.uid??'']?.moduleId??lesson.section_title??''}/></label><label className="pm-admin-field"><span>Lesson order</span><input key={`${lesson.uid}-${index}`} type="number" min={1} max={value.lessons.filter(item=>item.section_title===lesson.section_title).length} defaultValue={value.lessons.slice(0,index+1).filter(item=>item.section_title===lesson.section_title).length} onBlur={e=>{const position=Number(e.target.value);reorderLesson(index,position);e.target.value=String(position>=1&&position<=value.lessons.filter(item=>item.section_title===lesson.section_title).length&&Number.isInteger(position)?position:value.lessons.slice(0,index+1).filter(item=>item.section_title===lesson.section_title).length);}}/></label></details></>}
                    {!bulkReview && <>
                    <label className="pm-admin-field"><span>Video URL (optional for reading lessons · HTTPS direct video link)</span><input type="url" maxLength={2000} value={lesson.video_url ?? ''} onChange={e => setLesson(index, { video_url: e.target.value })}/>{fieldError(`lessons.${index}.video_url`)}</label>
                    {([['learning_outcome', 'Learning outcome', 1000], ['reading_heading', 'Reading heading', 200], ['transcript', 'Video transcript', 20000]] as const).map(([field, label, max]) => <label className="pm-admin-field" key={field}><span>{label} (optional)</span><textarea rows={field === 'transcript' ? 4 : 2} maxLength={max} value={lesson[field] ?? ''} onChange={e => setLesson(index, { [field]: e.target.value })}/>{fieldError(`lessons.${index}.${field}`)}</label>)}
                    <div className="pm-course-admin-fields">{([['read_minutes','Reading minutes',600],['video_seconds','Video duration (seconds)',86400]] as const).map(([field,label,max]) => <label key={field} className="pm-admin-field"><span>{label} (optional)</span><input type="number" min={1} max={max} value={lesson[field] ?? ''} onChange={e => setLesson(index,{[field]:e.target.value ? Number(e.target.value) : null})}/>{fieldError(`lessons.${index}.${field}`)}</label>)}</div>
                    </>}
                    </>}
                    {showTab('Cue cards') && <div className="pm-course-admin-repeat-card"><div className="pm-course-admin-section-heading"><h3 className="pm-admin-subheading">Cue cards ({lesson.cue_cards?.length ?? 0})</h3><p>Each card has a question on the front and an answer on the back. Add as many as needed, up to 60 per lesson.</p></div>{lesson.cue_cards === undefined && !!lesson.faq?.length && <button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={() => setLesson(index, {cue_cards: lesson.faq!.map(pair => ({...pair}))})}>Copy existing lesson Q&amp;A to cue cards</button>}{(lesson.cue_cards ?? []).map((pair, ci) => <div key={ci} className="pm-course-admin-repeat-card"><label className="pm-admin-field"><span>Question</span><input required aria-invalid={!!errors[`lessons.${index}.cue_cards.${ci}.question`] || undefined} aria-describedby={errors[`lessons.${index}.cue_cards.${ci}.question`] ? `lessons.${index}.cue_cards.${ci}.question-error` : undefined} maxLength={300} value={pair.question} onChange={e => setLesson(index,{cue_cards:lesson.cue_cards!.map((item,i) => i===ci ? {...item,question:e.target.value} : item)})}/>{fieldError(`lessons.${index}.cue_cards.${ci}.question`)}</label><label className="pm-admin-field"><span>Answer</span><textarea required aria-invalid={!!errors[`lessons.${index}.cue_cards.${ci}.answer`] || undefined} aria-describedby={errors[`lessons.${index}.cue_cards.${ci}.answer`] ? `lessons.${index}.cue_cards.${ci}.answer-error` : undefined} rows={3} maxLength={3000} value={pair.answer} onChange={e => setLesson(index,{cue_cards:lesson.cue_cards!.map((item,i) => i===ci ? {...item,answer:e.target.value} : item)})}/>{fieldError(`lessons.${index}.cue_cards.${ci}.answer`)}</label><button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={() => setLesson(index,{cue_cards:lesson.cue_cards!.filter((_,i) => i!==ci)})}>Remove card</button></div>)}<button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={(lesson.cue_cards?.length ?? 0)>=60} onClick={() => setLesson(index,{cue_cards:[...(lesson.cue_cards ?? []),{question:'',answer:''}]})}>Add cue card</button>{fieldError(`lessons.${index}.cue_cards`)}</div>}
                    {showTab('Key takeaways') && ([['takeaway', 'Definition (key takeaway)'], ['when_to_apply', 'When to apply it'], ['example', 'Example scenario'], ['references', 'Learning references'], ['application', 'Practical implication']] as const).filter(([field])=>!bulkReview||field!=='references').map(([field, label]) => <label className="pm-admin-field" key={field}><span>{label} (optional)</span><textarea rows={2} maxLength={5000} value={lesson[field] ?? ''} onChange={e => setLesson(index, { [field]: e.target.value })}/>{fieldError(`lessons.${index}.${field}`)}</label>)}
                    {showTab('References') && <>{bulkReview && <label className="pm-admin-field"><span>Learning references</span><textarea rows={4} maxLength={5000} value={lesson.references??''} onChange={e=>setLesson(index,{references:e.target.value})}/>{fieldError(`lessons.${index}.references`)}</label>}<LessonReferenceLinks allowLinks={(dropdowns.course_resource_kind ?? []).some(option => option.value === 'link')} lessonIndex={index} errors={errors} canAttach={!!lesson.section_title && !!lesson.topic_title} links={lesson.reference_links ?? []} onChange={reference_links => setLesson(index, { reference_links })}/></>}
                    {showTab('Knowledge check') && <LessonKnowledgeChecks lessonIndex={index} errors={errors} canAttach={!!lesson.section_title && !!lesson.topic_title} questions={lesson.knowledge_checks ?? []} readingSections={lesson.reading_sections ?? []} kinds={dropdowns.course_question_kind ?? []} difficulties={dropdowns.course_question_difficulty ?? []} onChange={knowledge_checks => setLesson(index, { knowledge_checks })}/>}
                    {showTab('Lesson details') && (!bulkReview || !!lesson.faq?.length) && <div className="pm-course-admin-repeat-card"><strong>Lesson Q&amp;A (optional)</strong>{(lesson.faq ?? []).map((pair, qi) => <div key={qi} className="pm-course-admin-repeat-card"><label className="pm-admin-field"><span>Question</span><input maxLength={300} value={pair.question} onChange={e => setLesson(index,{faq:lesson.faq!.map((item,i) => i===qi ? {...item,question:e.target.value} : item)})}/></label><label className="pm-admin-field"><span>Answer</span><textarea rows={3} maxLength={3000} value={pair.answer} onChange={e => setLesson(index,{faq:lesson.faq!.map((item,i) => i===qi ? {...item,answer:e.target.value} : item)})}/></label><button type="button" className="pm-admin-button" onClick={() => setLesson(index,{faq:lesson.faq!.filter((_,i) => i!==qi)})}>Remove Q&amp;A</button></div>)}<button type="button" className="pm-admin-button" disabled={(lesson.faq?.length ?? 0)>=20} onClick={() => setLesson(index,{faq:[...(lesson.faq ?? []),{question:'',answer:''}]})}><Plus size={16}/> Add lesson Q&amp;A</button></div>}
                </div>)}</div>
                {fieldError('lessons')}
                {!bulkReview && <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={value.lessons.length >= 100} onClick={() => update('lessons', [...value.lessons, { title: '', body: '' }])}><Plus size={16}/> Add lesson</button>}
            </section>}
            {(!bulkReview||selectedLesson===null) && <>
            <section id="course-provider" className="pm-admin-panel pm-course-admin-section">
                <div className="pm-course-admin-section-heading"><h2>Course provider</h2><p>Shown in the provider card on the course details page.</p></div>
                <label className="pm-admin-field"><span>Provider name</span><input value={value.presentation.provider_name} maxLength={120} onChange={e => setPresentation('provider_name', e.target.value)}/>{fieldError('presentation.provider_name')}</label>
                <label className="pm-admin-field"><span>Provider description</span><textarea rows={3} value={value.presentation.provider_description} maxLength={1000} onChange={e => setPresentation('provider_description', e.target.value)}/>{fieldError('presentation.provider_description')}</label>
            </section>
            {([{field: 'faq', title: 'Q&A', hint: 'Additional course-specific questions. Access, duration and video answers are generated from actual course settings.', max: 20}, {field: 'practice_examples', title: 'Public practice examples', hint: 'Unscored learning examples visible to visitors. Add scored multiple-choice questions in the lesson knowledge check or Questions & resources.', max: 10}] as const).map(({field, title, hint, max}) => <section id={`course-${field}`} className="pm-admin-panel pm-course-admin-section" key={field}>
                <div className="pm-course-admin-section-heading"><h2>{title}</h2><p>{hint}</p></div>
                {value.presentation[field].map((pair, index) => <div className="pm-course-admin-repeat-card" key={index}>
                    <div className="pm-course-admin-repeat-card-head"><strong>Question {index+1}</strong><button type="button" className="pm-course-admin-remove" onClick={() => setPresentation(field, value.presentation[field].filter((_, i) => i !== index))}><Trash2 size={16}/> Remove</button></div>
                    <label className="pm-admin-field"><span>Question</span><input value={pair.question} maxLength={field === 'faq' ? 200 : 500} onChange={e => setPresentation(field, value.presentation[field].map((item, i) => i === index ? {...item, question: e.target.value} : item))}/>{fieldError(`presentation.${field}.${index}.question`)}</label>
                    <label className="pm-admin-field"><span>Answer</span><textarea rows={3} value={pair.answer} maxLength={field === 'faq' ? 2000 : 3000} onChange={e => setPresentation(field, value.presentation[field].map((item, i) => i === index ? {...item, answer: e.target.value} : item))}/>{fieldError(`presentation.${field}.${index}.answer`)}</label>
                </div>)}
                {fieldError(`presentation.${field}`)}
                <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={value.presentation[field].length >= max} onClick={() => setPresentation(field, [...value.presentation[field], {question: '', answer: ''}])}><Plus size={16}/> Add question</button>
            </section>)}
            <section id="course-practice-settings" className="pm-admin-panel pm-course-admin-section">
                <div className="pm-course-admin-section-heading"><h2>Course practice settings</h2><p>Configure the separate course practice session. Lesson knowledge checks are available independently.</p></div>
                <label className="pm-course-admin-publish"><input type="checkbox" checked={value.practice_enabled} onChange={e => update('practice_enabled', e.target.checked)}/><span><strong>Enable course practice</strong></span></label>{fieldError('practice_enabled')}
                <div className="pm-course-admin-fields"><label className="pm-admin-field"><span>Questions per practice session</span><input type="number" min={1} max={100} value={value.practice_question_count} onChange={e => update('practice_question_count', Number(e.target.value))}/>{fieldError('practice_question_count')}</label><label className="pm-admin-field"><span>Practice duration (minutes)</span><input type="number" min={1} max={240} value={value.practice_duration_minutes} onChange={e => update('practice_duration_minutes', Number(e.target.value))}/>{fieldError('practice_duration_minutes')}</label></div>
            </section>
            </>}
            {unboundErrorKeys.some(key => errors[key]) && <div data-course-error-fallback className="pm-admin-notice pm-admin-notice-error" role="alert"><ul>{unboundErrorKeys.filter(key => errors[key]).map(key => <li key={key}>{key.startsWith('lessons.') ? `${key}: ` : ''}{errors[key]}</li>)}</ul></div>}
            {!bulkReview && <section id="course-publication" className="pm-admin-panel pm-course-admin-savebar">
                <label className="pm-course-admin-publish"><input type="checkbox" checked={value.is_published} onChange={e => update('is_published', e.target.checked)}/><span><strong>Publish this course</strong><small>Allow members to discover and enroll in this course.</small></span></label>
                <div className="pm-course-admin-footer-actions"><Link className="pm-admin-button" href="/admin/learning/courses">Cancel</Link><button type="submit" className="pm-admin-button pm-admin-button-primary" disabled={busy}><Save size={17}/>{busy ? 'Saving…' : isEditing ? 'Save changes' : 'Create course'}</button></div>
            </section>}
            {bulkReview && <><div role="status" className="pm-admin-meta">{saved}</div><div className="pm-import-actions"><button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={busy} onClick={()=>void reviewSave(false)}>{busy?'Saving…':'Save draft'}</button><button type="button" className="pm-admin-button pm-admin-button-primary" disabled={busy} onClick={()=>void reviewSave(true)}>Continue to final review <ArrowRight size={16}/></button></div></>}
            </ReviewFields>
        </form>
        </ReviewGrid>
        {bulkReview && preview && selectedLesson!==null && value.lessons[selectedLesson] && <DraftLessonPreview lesson={value.lessons[selectedLesson]} position={selectedLesson+1} close={()=>setPreview(false)}/>}
    </AdminLayout>;
}
