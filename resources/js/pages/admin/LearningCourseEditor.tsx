import { useAdminAccess } from '@/lib/admin-access';
import { applicationUrl } from '@/lib/application-url';
import { imageUploadGuidance } from '@/components/pm/imageUploadGuidance';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, BookOpen, Building2, CheckCircle2, ChevronDown, ChevronRight, CircleHelp, ClipboardCheck, ExternalLink, FileText, Folder, ImagePlus, Layers3, LayoutGrid, Plus, Save, Settings2, Target, Trash2, Upload } from 'lucide-react';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { AdminLayout } from '@/layouts/admin/AdminLayout';
import { ImportSteps, importRequest, importRoot, type ImportDraft, type ImportErrors } from '@/components/admin/learning/CourseImportWorkflow';
import { CourseFileUpload } from '@/components/admin/learning/CourseFileUpload';
import { readingEditorText, readingEditorPatch } from '@/components/admin/learning/readingEditor';
import { LessonFormatField } from '@/components/admin/learning/LessonFormatField';
import { LiveCourseBanner, type LiveCourseUpdate } from '@/components/admin/course-updates/LiveCourseBanner';
import { LockedNote, LockedTag, PLAN_RANK } from '@/components/admin/course-updates/LockedNote';
import type { LockedDetails } from '@/components/admin/course-updates/types';
import { AiTextEdit } from '@/components/admin/learning/AiTextEdit';
import { DraftLessonPreview } from '@/components/admin/learning/DraftLessonPreview';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { courseLanguageLabel } from '@/components/learning/courseLanguageLabel';
import { LessonContentManager, type LessonContentData } from '@/components/admin/learning/LessonContentManager';
import { LessonKnowledgeChecks, LessonReferenceLinks, type KnowledgeCheckInput, type ReferenceLinkInput } from '@/components/admin/learning/LessonKnowledgeChecks';

import { LessonGlossaryEditor } from '@/components/admin/learning/LessonGlossaryEditor';
import { LessonTakeawayEditor } from '@/components/admin/learning/LessonTakeawayEditor';
import { lessonTakeawayRows } from '@/components/learning/lessonTakeawayOrder';
import { PublicPracticeEditor } from '@/components/admin/learning/PublicPracticeEditor';
import type { PublicPracticeExample, TakeawayKey, TakeawayRow, GlossaryEntry } from '@/types/learning';
import { adoptModules, newContentId, newLesson, projectModules, type Module as Section } from '@/components/admin/learning/courseHierarchy';
type DraftDocument = {title:string;description:string;file:File|null};
type SavedDocument = {id:number;lesson_uid:string;title:string;original_name:string|null;is_published:boolean};
export type Lesson = { _documents?: DraftDocument[]; reading_formatted?: boolean; _readingDraft?: string; _imageFile?: File | null; image_path?: string | null; image_url?: string | null; practice_scenario?: QAPair | null; takeaway_rows?: TakeawayRow[]; takeaway_order?: TakeawayKey[]; lesson_id?: string; module_id?: string; lesson_type?: 'reading'|'video'|'mixed'; reference_citations?: {source_title:string;source_locator?:string|null}[]; reading_sections?: {heading:string;body:string}[]; uid?: string; section_title?: string; topic_title?: string; title: string; body: string; video_url?: string; takeaway?: string; when_to_apply?: string; example?: string; application?: string; references?: string; faq?: QAPair[]; cue_cards?: QAPair[]; glossary?: GlossaryEntry[]; learning_outcome?: string; reading_heading?: string; read_minutes?: number | null; video_seconds?: number | null; transcript?: string; knowledge_checks?: KnowledgeCheckInput[]; reference_links?: ReferenceLinkInput[]; resource_links?: ReferenceLinkInput[] };
type QAPair = { question: string; answer: string };
type Presentation = { source_course_id?:string; audience?:string; language?:string; source_attribution?:string | null; course_note?:string | null; type: string; tags: string[]; provider_name: string; provider_description: string; faq: QAPair[]; practice_examples: PublicPracticeExample[] };
const defaultPresentation: Presentation = { type: 'Professional development', tags: [], provider_name: 'PMwaypoint by ITQAN', provider_description: 'Project management learning and exam preparation resources.', faq: [], practice_examples: [] };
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

const allCourseTabs = [['course-info','Course information',LayoutGrid], ['course-objectives','Learning objectives',Target], ['course-outline','Modules',BookOpen], ['course-lessons','Lessons',Layers3], ['course-resources','Resources',Folder], ['course-provider','Provider',Building2], ['course-faq','Q&A',CircleHelp], ['course-practice_examples','Practice examples',ClipboardCheck], ['course-practice-settings','Practice settings',Settings2], ['course-publication','Publication',CheckCircle2]] as const;
type CourseTab = typeof allCourseTabs[number][0];
function courseErrorTab(key: string): CourseTab {
    if (key.startsWith('lessons') || key.startsWith('lesson_images')) return 'course-lessons';
    if (key.startsWith('outline')) return 'course-outline';
    if (key.startsWith('objectives')) return 'course-objectives';
    if (key.startsWith('presentation.provider')) return 'course-provider';
    if (key.startsWith('presentation.faq')) return 'course-faq';
    if (key.startsWith('presentation.practice_examples')) return 'course-practice_examples';
    if (key.startsWith('practice_')) return 'course-practice-settings';
    if (key === 'is_published') return 'course-publication';
    return 'course-info';
}
function lessonErrorTab(field:string): ReviewTab { return field==='practice_scenario'?'Practice scenario':field==='knowledge_checks'?'Knowledge check':field==='cue_cards'?'Cue cards':field==='glossary'?'Glossary':field==='faq'?'Q&A':['reading_sections','body','reading_heading'].includes(field)?'Reading':field==='resource_links'?'Resources':['references','reference_citations','reference_links'].includes(field)?'References':['takeaway','when_to_apply','example','application','takeaway_order','takeaway_rows'].includes(field)?'Key takeaways':'Lesson details'; }
const reviewTabs = ['Lesson details', 'Reading', 'Key takeaways', 'Cue cards', 'Glossary', 'Q&A', 'Knowledge check', 'Practice scenario', 'References', 'Resources'] as const;
const lessonViewIcons = { 'Lesson details':FileText, Reading:BookOpen, 'Key takeaways':Target, 'Practice scenario':ClipboardCheck, 'Cue cards':Layers3, Glossary:BookOpen, 'Q&A':CircleHelp, 'Knowledge check':CircleHelp, References:ExternalLink, Resources:Folder } as const;
type ReviewTab = typeof reviewTabs[number];
function courseInput(course: ExistingCourse | null, dropdowns: Dropdowns, sourceIds?: Record<string,{lessonId:string;moduleId:string}>): CourseInput {
    if (course) return {
        title: course.title, summary: course.summary, overview: course.overview,
        category: course.category ?? '', level: course.level, minutes: course.minutes,
        access_tier: course.accessTier ?? '', is_published: course.isPublished, certificate_enabled: course.certificateEnabled, presentation: course.presentation ?? defaultPresentation, sort_order: course.sortOrder ?? 999, practice_enabled: course.practiceEnabled ?? false, practice_question_count: course.practiceQuestionCount ?? 10, practice_duration_minutes: course.practiceDurationMinutes ?? 15,
        objectives: course.objectives?.length ? course.objectives : [''],
        ...adoptModules(course.outline?.length ? course.outline : [{title:'',topics:['']}], course.lessons?.length ? course.lessons : [{title:'',body:''}], sourceIds),
    };
    const module = {module_id:newContentId(), title:'', topics:['']};
    return {
        ...defaults, outline:[module], lessons:[newLesson(module)],
        category: dropdowns.course_category?.[0]?.value ?? '',
        level: dropdowns.course_level?.[0]?.value ?? '',
        access_tier: (dropdowns.course_access?.[0]?.value ?? '') as CourseInput['access_tier'],
    };
}
export default function LearningCourseEditor({ course, dropdowns, bulkReview, lessonContent, editorSection, update: liveUpdate, locked }: { locked?: LockedDetails | null; update?: LiveCourseUpdate | null; lessonContent?: LessonContentData | null; editorSection?: string | null; course: ExistingCourse | null; dropdowns: Dropdowns; bulkReview?: {documents?:SavedDocument[];revision:string;drafts:ImportDraft[];sourceIds?:Record<string,{lessonId:string;moduleId:string}>} }) {
    const { can } = useAdminAccess();
    const canPublish = can('courses.publish');
    const canUpload = can('courses.upload');
    const canAskAi = can('courses.create');
    const courseTabs = allCourseTabs.filter(([id]) => id !== 'course-publication' || canPublish);
    const [value, setValue] = useState<CourseInput>(() => courseInput(course, dropdowns, bulkReview?.sourceIds));
    const moduleMode = value.outline.length > 0 && value.outline.every(module=>!!module.module_id) && value.lessons.every(lesson=>!!lesson.lesson_id && !!lesson.module_id);
    const [unlocked, setUnlocked] = useState(false);
    const hold = !!locked && !unlocked;
    const [languageText, setLanguageText] = useState(() => courseLanguageLabel(value.presentation.language ?? ''));
    const [expandedLesson, setExpandedLesson] = useState<number | null>(() => {
        const index = course?.lessons.findIndex(lesson => lesson.uid && lesson.uid === lessonContent?.initialLesson) ?? -1;
        return index >= 0 ? index : course ? null : 0;
    });
    const [expandedSection, setExpandedSection] = useState<number | null>(course ? null : 0);
    const [contentOpen, setContentOpen] = useState(!!lessonContent);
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
    const formRef = useRef<HTMLElement>(null);
    const scrollToError = useRef(false);
    const [unboundErrorKeys, setUnboundErrorKeys] = useState<string[]>([]);
    const isEditing = !!course;
    const [selectedLesson, setSelectedLesson] = useState<number | null>(bulkReview ? 0 : null);
    const [reviewTab, setReviewTab] = useState<ReviewTab>(()=>lessonContent?.initialTab==='questions'?'Knowledge check':lessonContent?.initialTab==='resources'?'Resources':lessonContent?.initialTab==='references'?'References':'Lesson details');
    const [courseTab, setCourseTab] = useState<CourseTab>(() => editorSection==='course-resources'?'course-resources':lessonContent ? 'course-lessons' : courseTabs.find(([id]) => id === editorSection)?.[0] ?? 'course-info');
    const { flash } = usePage<{flash?: {status?: string}}>().props;
    const [contentLoading, setContentLoading] = useState(false);
    const [contentAttachmentBusy, setAttachmentBusy] = useState(false);
    const [editorUploads,setEditorUploads]=useState<Record<string,boolean>>({});
    const setEditorUploadBusy=(id:string,pending:boolean)=>setEditorUploads(old=>{const next={...old};if(pending)next[id]=true;else delete next[id];return next;});
    const attachmentBusy=contentAttachmentBusy||Object.keys(editorUploads).length>0;
    const [contentError, setContentError] = useState('');
    const savedLessons = useMemo(()=>new Map((course?.lessons ?? []).filter(lesson=>lesson.uid).map(lesson=>[lesson.uid!,lesson])),[course?.lessons]);
    const requestedLesson = useRef(lessonContent?.initialLesson);
    useEffect(() => {
        if (requestedLesson.current === lessonContent?.initialLesson) return;
        requestedLesson.current = lessonContent?.initialLesson;
        if (!requestedLesson.current) return;
        const index = value.lessons.findIndex(lesson => lesson.uid === requestedLesson.current);
        if (index >= 0) setExpandedLesson(index);
    }, [lessonContent?.initialLesson, value.lessons]);
    const showCourseSection = (id: CourseTab) => !!bulkReview || courseTab === id;
    const openLessonContent = (tab?: 'questions' | 'resources' | 'references', uid?: string, resourceHub=false) => {
        if (!course || contentLoading || busy || attachmentBusy) return;
        setContentError('');
        if (!tab) { setContentOpen(false); return; }
        if (!uid) setExpandedLesson(null);
        setCourseTab(resourceHub?'course-resources':'course-lessons');
        if (!resourceHub && courseTab!=='course-resources' && lessonContent && (lessonContent.initialLesson || undefined) === uid && lessonContent.initialTab === tab) { setContentOpen(true); return; }
        setContentLoading(true);
        setContentOpen(false);
        router.get(applicationUrl(`/admin/learning/courses/${course.id}/edit`), {tab, ...(uid ? {lesson:uid} : {}), ...(resourceHub?{editor_section:'course-resources'}:{})}, {preserveState:true, preserveScroll:true, only:['lessonContent'], onError:()=>setContentError('Could not load the saved lesson content. Please try again.'), onHttpException:response=>{setContentError(response.status===404?'The saved lesson no longer exists. Reload the course.':response.status===403||response.status===419?'Your access or session has changed. Reload the page and sign in again if needed.':'Could not load lesson content. Please try again.');return false;}, onNetworkError:()=>{setContentError('Connection failed. Please try again.');return false;}, onSuccess:()=>setContentOpen(true), onFinish:()=>setContentLoading(false)});
    };
    const selectCourseTab = (id:CourseTab) => {
        if(id==='course-resources'&&course){openLessonContent('resources',undefined,true);return;}
        if(courseTab==='course-resources')setContentOpen(false);
        setCourseTab(id);
    };
    const contentManager = course && lessonContent && <LessonContentManager key={`${lessonContent.initialLesson ?? 'all'}-${lessonContent.initialTab}`} {...lessonContent} course={course} dropdowns={dropdowns} onBusyChange={setAttachmentBusy} onClose={()=>openLessonContent()}/>;
    const EditorContainer = bulkReview ? 'form' : 'div';

    // Show each validation message once. Hidden-tab or request errors have a
    // fallback near the save actions; visible field errors stay beside fields.
    useLayoutEffect(() => {
        const form = formRef.current;
        if (!form) return;
        const keys = Object.keys(errors);
        const inline = keys.length ? Array.from(form.querySelectorAll<HTMLElement>('[data-course-error]')) : [];
        const rendered = new Set(inline.filter(element => element.getClientRects().length).map(element => element.dataset.courseError));
        const remaining = keys.filter(key => !rendered.has(key));
        setUnboundErrorKeys(previous => previous.length === remaining.length && previous.every((key, index) => key === remaining[index]) ? previous : remaining);
        if (scrollToError.current) {
            scrollToError.current = false;
            const target = inline.find(element => element.getClientRects().length);
            if (target) target.scrollIntoView({ block: 'center' });
            else if (remaining.length) requestAnimationFrame(() => form.querySelector<HTMLElement>('[data-course-error-fallback]')?.scrollIntoView({ block: 'center' }));
        }
    }, [errors, selectedLesson, reviewTab, value, courseTab, expandedLesson, contentOpen]);
    const [documents,setDocuments]=useState<SavedDocument[]>(bulkReview?.documents??[]);
    const [revision, setRevision] = useState(bulkReview?.revision ?? '');
    const [saved, setSaved] = useState('');
    const [preview, setPreview] = useState(false);
    
    const reviewLock = useRef(false);
    const serializedValue = bulkReview ? JSON.stringify(value) : '';
    const savedValue = useRef(serializedValue);
    const dirty = !!bulkReview && (serializedValue !== savedValue.current || !!cover || value.lessons.some(lesson=>!!lesson._imageFile||!!lesson._documents?.length));
    const ReviewGrid = bulkReview ? 'div' : Fragment;
    const ReviewFields = bulkReview ? 'fieldset' : Fragment;
    useEffect(() => {
        if (!bulkReview || !dirty) return;
        const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
        const off = router.on('before', () => reviewLock.current || window.confirm('Leave this draft without saving your changes?'));
        window.addEventListener('beforeunload', beforeUnload);
        return () => { off(); window.removeEventListener('beforeunload', beforeUnload); };
    }, [bulkReview, dirty]);
    const showTab = (tab:ReviewTab) => reviewTab === tab;
    const reorderLesson = (index:number, position:number) => {
        const original = value.lessons[index];
        const positions = value.lessons.flatMap((lesson,i)=>(moduleMode?lesson.module_id===original.module_id:lesson.section_title===original.section_title)?[i]:[]);
        if (!Number.isInteger(position) || position<1 || position>positions.length) return;
        const reordered = positions.map(i=>value.lessons[i]);
        reordered.splice(positions.indexOf(index),1); reordered.splice(position-1,0,original);
        const lessons = value.lessons.slice(); positions.forEach((i,n)=>{lessons[i]=reordered[n];});
        if(moduleMode)setValue(old=>({...old,...projectModules(old.outline,lessons)}));else setValue(old=>({...old,lessons,outline:old.outline.map(section=>section.title===original.section_title && reordered.length===section.topics.length && new Set(reordered.map(lesson=>lesson.topic_title)).size===section.topics.length && reordered.every(lesson=>section.topics.includes(lesson.topic_title??'')) ? {...section,topics:reordered.map(lesson=>lesson.topic_title!)} : section)}));
        setSelectedLesson(positions[position-1]);
    };
    const switchLesson = (index:number|null) => { if (attachmentBusy || busy) return; setSelectedLesson(index); setReviewTab('Lesson details'); setSaved(''); };
    const payload = () => ({...value, lesson_image_indices:value.lessons.flatMap((lesson,index)=>lesson._imageFile?[index]:[]), lessons:value.lessons.map(({_readingDraft,_imageFile,_documents,...lesson})=>lesson),category:value.category || null,access_tier:value.access_tier || null,presentation:{...value.presentation,tags:value.presentation.tags.map(tag=>tag.trim()).filter(Boolean)}});
    const reviewSave = async (finalize:boolean) => {
        if (!course || reviewLock.current || attachmentBusy) return;
        reviewLock.current = true; setBusy(true); setErrors({}); setSaved('');
        const form = new FormData();
        form.append('course_payload', JSON.stringify({...payload(),is_published:false}));
        form.append('revision', revision); form.append('finalize', finalize?'1':'0');
        if(cover)form.append('cover_image',cover);
        value.lessons.forEach((lesson,index)=>{if(lesson._imageFile)form.append(`lesson_images[${index}]`,lesson._imageFile);});
        value.lessons.forEach((lesson,index)=>lesson._documents?.forEach((doc,i)=>{
            form.append(`draft_documents[${index}][${i}][title]`,doc.title);
            form.append(`draft_documents[${index}][${i}][description]`,doc.description);
            if(doc.file)form.append(`draft_documents[${index}][${i}][file]`,doc.file);
        }));
        try {
            const result = await importRequest<{documents?:SavedDocument[];revision:string;url:string|null;coverUrl:string|null;practiceExamples?:PublicPracticeExample[];lessonImages?:{uid:string;image_path:string|null;image_url:string|null}[]}>(`${importRoot}/${course.id}/review`,form);
            const savedLessons=value.lessons.map((lesson,index)=>({...lesson,...result.lessonImages?.[index],_imageFile:null,_documents:undefined}));
            if(result.documents)setDocuments(result.documents);
            const nextValue={...value,lessons:savedLessons,presentation:{...value.presentation,practice_examples:result.practiceExamples??value.presentation.practice_examples}};setValue(nextValue);savedValue.current=JSON.stringify(nextValue); setRevision(result.revision); setSavedCover(result.coverUrl); setCover(null); setSaved('Draft saved.');
            if(result.url) router.visit(applicationUrl(result.url), {onFinish:()=>{reviewLock.current=false;setBusy(false);}});
            else {reviewLock.current=false;setBusy(false); }
        } catch(error) {
            const next = error as ImportErrors; scrollToError.current = true; setErrors(next); const sectionError = Object.keys(next).find(key=>/^outline\.\d+/.test(key)); if(sectionError) setExpandedSection(Number(sectionError.split('.')[1])); const key=Object.keys(next).find(k=>/^(?:lessons|lesson_images|draft_documents)\.\d+/.test(k));
            if(key){const [,index,field]=key.split('.');setSelectedLesson(Number(index));setReviewTab(key.startsWith('draft_documents.')?'Resources':lessonErrorTab(field));}
            else if(Object.keys(next).some(k=>/^(title|summary|overview|category|outline|presentation|objectives|level|access_tier|cover_image|minutes|practice)/.test(k)))setSelectedLesson(null);
            reviewLock.current=false;setBusy(false);
        }
    };
    const update = <K extends keyof CourseInput>(key: K, fieldValue: CourseInput[K]) => setValue(old => ({ ...old, [key]: fieldValue }));
    const setPresentation = <K extends keyof Presentation>(key: K, next: Presentation[K]) => setValue(old => ({ ...old, presentation: { ...old.presentation, [key]: next } }));
    const setObjective = (index: number, text: string) => update('objectives', value.objectives.map((item, i) => i === index ? text : item));
    const setSection = (index: number, patch: Partial<Section>) => setValue(old => {
        if (moduleMode) return {...old,...projectModules(old.outline.map((module,i)=>i===index?{...module,...patch}:module),old.lessons)};
        const original = old.outline[index];
        return { ...old, outline: old.outline.map((item, i) => i === index ? { ...item, ...patch } : item), lessons: old.lessons.map(lesson => lesson.section_title === original.title && original.title ? { ...lesson, section_title: patch.title ?? original.title, topic_title: patch.topics && !patch.topics.includes(lesson.topic_title ?? '') ? '' : lesson.topic_title } : lesson) };
    });
    const setLesson = (index: number, patch: Partial<Lesson>) => {
        const lessons = value.lessons.map((item, i) => i === index ? { ...item, ...patch } : item);
        if (moduleMode && ('title' in patch || 'module_id' in patch)) {
            const next = projectModules(value.outline,lessons);
            setValue(old=>({...old,...next}));
            const target = next.lessons.findIndex(item=>item.lesson_id===lessons[index].lesson_id);
            setExpandedLesson(target); if(bulkReview)setSelectedLesson(target);
        } else {
            const identity=value.lessons[index];
            setValue(old=>({...old,lessons:old.lessons.map((item,i)=>(identity.uid?item.uid===identity.uid:identity.lesson_id?item.lesson_id===identity.lesson_id:i===index)?{...item,...patch}:item)}));
        }
    };
    // Historical lessons used FAQ as a fallback cue-card source; freeze that original deck when editing Q&A.
    const setLessonFaq = (index:number, faq:QAPair[]) => {
        const lesson=value.lessons[index];
        setLesson(index,{faq,cue_cards:lesson.cue_cards??(lesson.faq??[]).map(pair=>({...pair}))});
    };
    const addModule = () => {
        if (value.outline.length>=40 || value.lessons.length>=100) return;
        const module = {module_id:newContentId(),title:'',topics:[]};
        setValue(old=>({...old,...projectModules([...old.outline,module],old.lessons)}));
        setExpandedSection(value.outline.length);
    };
    const addModuleLesson = (module:Section) => {
        if(value.lessons.length>=100 || module.topics.length>=40) return;
        const lesson = newLesson(module);
        const next = projectModules(value.outline,[...value.lessons,lesson]);
        setValue(old=>({...old,...next}));
        const index = next.lessons.findIndex(item=>item.lesson_id===lesson.lesson_id);
        setExpandedLesson(index); setSelectedLesson(index); setCourseTab('course-lessons'); setReviewTab('Lesson details'); setContentOpen(false);
    };
    const openModuleLesson = (index:number) => {setExpandedLesson(index);setSelectedLesson(index);setReviewTab('Lesson details');setContentOpen(false);setCourseTab('course-lessons');};
    const moveModule = (index:number,target:number) => {
        const outline = [...value.outline]; [outline[index],outline[target]]=[outline[target],outline[index]];
        setValue(old=>({...old,...projectModules(outline,old.lessons)}));setExpandedSection(target);setExpandedLesson(null);
    };
    const removeModule = (index:number) => {
        const module=value.outline[index];
        if(value.lessons.some(lesson=>lesson.module_id===module.module_id)) return;
        update('outline',value.outline.filter((_,i)=>i!==index));setExpandedSection(null);
    };
    const updateCitations = (index:number, reference_citations:NonNullable<Lesson['reference_citations']>) => setLesson(index,{reference_citations,references:reference_citations.map(row=>row.source_title+(row.source_locator?' — '+row.source_locator:'')).join('\n')});
    const moveLesson = (index: number, target: number) => {
        const lessons = [...value.lessons];
        [lessons[index], lessons[target]] = [lessons[target], lessons[index]];
        if(moduleMode)setValue(old=>({...old,...projectModules(old.outline,lessons)}));else update('lessons', lessons);
        setExpandedLesson(previous => previous === index ? target : previous === target ? index : previous);
    };
    const removeLesson = (index: number) => {
        const lessons=value.lessons.filter((_, i) => i !== index);
        if(moduleMode)setValue(old=>({...old,...projectModules(old.outline,lessons)}));else update('lessons',lessons);
        setExpandedLesson(previous => previous === null || previous === index ? null : previous > index ? previous - 1 : previous);
        if (value.lessons[index].uid === lessonContent?.initialLesson) setContentOpen(false);
        if(bulkReview)setSelectedLesson(null);
    };
    
    const save = (event: FormEvent<HTMLElement>) => {
        event.preventDefault(); if (busy || attachmentBusy || contentLoading) return;
        if (bulkReview) { void reviewSave(false); return; }
        setBusy(true); setErrors({}); setSaved('');
        const url = isEditing ? `/admin/learning/courses/${course.id}` : '/admin/learning/courses';
        // Multipart POST with method spoofing ensures PHP reads the cover upload on edit.
        const destination = new URLSearchParams({editor_section:courseTab});
        if (courseTab === 'course-lessons') {
            if (contentOpen && lessonContent) {
                destination.set('tab', lessonContent.initialTab ?? 'questions');
                if (lessonContent.initialLesson) destination.set('lesson', lessonContent.initialLesson);
            } else if (expandedLesson !== null && (reviewTab === 'Knowledge check' || reviewTab === 'Resources')) {
                destination.set('tab', reviewTab === 'Knowledge check' ? 'questions' : 'resources');
                // New lessons acquire their permanent UID during this save.
                destination.set('lesson_position', String(expandedLesson));
            }
        }
        router.post(applicationUrl(`${url}?${destination}`), { course_payload: JSON.stringify(payload()), cover_image: cover || undefined, lesson_images: Object.fromEntries(value.lessons.flatMap((lesson,index)=>lesson._imageFile?[[index,lesson._imageFile]]:[])), ...(isEditing ? { _method: 'PUT' } : {}) }, {
            forceFormData: true,
            preserveState: true,
            preserveScroll: true,
            replace: true,
            onSuccess: page => {
                const persisted = page.props.course as ExistingCourse | null | undefined;
                if (!persisted) return;
                const next = courseInput(persisted, dropdowns);
                const activeLesson = expandedLesson === null ? null : value.lessons[expandedLesson];
                const nextIndex = activeLesson ? next.lessons.findIndex(lesson =>
                    activeLesson.uid ? lesson.uid === activeLesson.uid : !!activeLesson.lesson_id && lesson.lesson_id === activeLesson.lesson_id) : -1;
                setValue(next);
                setContentOpen(!!page.props.lessonContent);
                setExpandedLesson(expandedLesson === null ? null : nextIndex >= 0 ? nextIndex : expandedLesson < next.lessons.length ? expandedLesson : null);
                setLanguageText(courseLanguageLabel(next.presentation.language ?? ''));
                setCover(null);
                setSavedCover(persisted.coverUrl ?? null);
                setSaved(page.props.update ? '' : isEditing ? 'Changes saved successfully.' : 'Course created successfully.');
            },
            onError: next => { const first = Object.keys(next)[0]; if (first) { setCourseTab(courseErrorTab(first)); const match = /^(?:lessons|lesson_images)\.(\d+)/.exec(first); if (match) { setExpandedLesson(Number(match[1])); setContentOpen(false); setReviewTab(lessonErrorTab(first.split('.')[2])); } const sectionMatch = /^outline\.(\d+)/.exec(first); if (sectionMatch) setExpandedSection(Number(sectionMatch[1])); } scrollToError.current = true; setErrors(next); },
            onHttpException: response => { scrollToError.current=true; setErrors({request:response.status===429?'Too many requests. Try again shortly.':response.status===403||response.status===419?'Your access or session changed. Sign in again if needed.':'Could not save the course. Please try again.'}); return false; },
            onNetworkError:()=>{scrollToError.current=true;setErrors({request:'Connection failed. Please try again.'});return false;},
            onFinish: () => setBusy(false),
        });
    };
    const optionalClassification = !!bulkReview || (!!course && !value.is_published && !course.isPublished && (course.category === null || course.accessTier === null));
    const fieldError = (key: string) => errors[key] ? <small className="pm-admin-error" role="alert" id={`${key}-error`} data-course-error={key}>{errors[key]}</small> : null;

    return <AdminLayout active={bulkReview ? importRoot : "/admin/learning/courses"} title={bulkReview ? 'Review course draft' : isEditing ? 'Edit course' : 'Add course'} subtitle={bulkReview ? (canPublish ? 'Import a workbook, review the content and finalize your course.' : 'Review and save the draft for an authorized publisher.') : 'Manage the course details, curriculum, and access.'} breadcrumb={bulkReview ? ['PMwaypoint','Administration','Courses','Bulk upload'] : undefined} headingAction={bulkReview ? <span className="pm-import-badge">Draft</span> : undefined}>
        <Head title={`${bulkReview ? 'Review course draft' : isEditing ? 'Edit' : 'Add'} Course | PMwaypoint Admin`}/>
        {!bulkReview && <div className="pm-course-admin-heading pm-course-admin-editor-head">
            <Link href={applicationUrl("/admin/learning/courses")} className="pm-admin-button"><ArrowLeft size={17}/> Back to courses</Link>
            {!course && <Link href={applicationUrl("/admin/learning/courses/import")} className="pm-admin-button pm-admin-button-quiet"><Upload size={17}/> Bulk import</Link>}
            {course && can('courses.manage') && <Link href={applicationUrl(`/admin/learning/courses/${course.id}/reviews`)} className="pm-admin-button">Moderate reviews</Link>}
        </div>}
        {!bulkReview && liveUpdate && <LiveCourseBanner update={liveUpdate} canPublish={canPublish}/>}
        {bulkReview && <ImportSteps step={3}/>}
        <ReviewGrid {...(bulkReview ? {className:"pm-import-review-grid"} : {})}>
        {bulkReview && <aside className="pm-admin-panel pm-import-outline"><h2>Course outline</h2>{bulkReview.drafts.length>1 && <AdminChoice id="bulk-review-course" label="Draft course" value={String(course?.id ?? '')} disabled={busy||attachmentBusy} options={bulkReview.drafts.map(draft=>({value:String(draft.id),label:draft.title}))} onChange={next=>router.visit(applicationUrl(`${importRoot}/${next}/review`))}/>}<button type="button" className={`pm-admin-button pm-admin-button-quiet ${selectedLesson===null?'is-selected':''}`} onClick={()=>switchLesson(null)}>Course details &amp; modules</button>{value.outline.map((section,si)=><details key={section.module_id??si} className="pm-import-outline-group pm-import-details" open={selectedLesson!==null && (moduleMode?value.lessons[selectedLesson]?.module_id===section.module_id:value.lessons[selectedLesson]?.section_title===section.title) || undefined}><summary>{section.title||'Untitled module'} <small>({section.topics.length})</small></summary>{value.lessons.map((lesson,index)=>(moduleMode?lesson.module_id===section.module_id:lesson.section_title===section.title)?<button key={lesson.uid??lesson.lesson_id??index} type="button" aria-current={selectedLesson===index?'true':undefined} className={`pm-admin-button pm-admin-button-quiet ${selectedLesson===index?'is-selected':''}`} onClick={()=>switchLesson(index)}>{value.lessons.slice(0,index+1).filter(item=>moduleMode?item.module_id===section.module_id:item.section_title===section.title).length}. {lesson.title}</button>:null)}</details>)}{value.lessons.map((lesson,index)=>!value.outline.some(section=>moduleMode?section.module_id===lesson.module_id:section.title===lesson.section_title)?<button type="button" key={lesson.uid??lesson.lesson_id??index} className="pm-admin-button pm-admin-button-quiet" onClick={()=>switchLesson(index)}>{index+1}. {lesson.title}</button>:null)}</aside>}
        <EditorContainer ref={(node: HTMLElement | null) => {formRef.current = node;}} className={`pm-course-admin-editor${bulkReview?' pm-admin-panel pm-import-editor':''}`} {...(bulkReview ? {onSubmit:save,noValidate:true} : {})}>
            {!bulkReview && <form id="course-editor-submit" onSubmit={save} noValidate/>}
            {bulkReview && <div className="pm-import-heading"><h2>{selectedLesson===null?'Course details & modules':value.lessons[selectedLesson]?.title}</h2>{selectedLesson!==null&&<button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={()=>setPreview(true)}>Preview lesson <ExternalLink size={15}/></button>}</div>}
            {bulkReview && selectedLesson!==null && <nav className="pm-import-review-tabs" aria-label="Lesson editing sections">{reviewTabs.map(tab=>{const Icon=lessonViewIcons[tab];return <button type="button" key={tab} className={`pm-admin-button pm-admin-button-quiet ${reviewTab===tab?'is-selected':''}`} aria-pressed={reviewTab===tab} disabled={busy||attachmentBusy} onClick={()=>{setReviewTab(tab);setSaved('');}}><Icon size={16} aria-hidden="true"/>{tab}</button>;})}</nav>}
            <ReviewFields {...(bulkReview ? {disabled:busy,className:"pm-import-fields"} : {})}>
            {!bulkReview && <nav className="pm-admin-panel pm-course-editor-nav pm-course-content-tabs" role="tablist" aria-label="Course editing sections">{courseTabs.map(([id,label,Icon],index) => <button key={id} type="button" id={`${id}-tab`} role="tab" aria-selected={courseTab===id} aria-controls={id} tabIndex={courseTab===id?0:-1} className={courseTab===id?'is-active':''} disabled={attachmentBusy || busy || contentLoading} onClick={()=>selectCourseTab(id)} onKeyDown={event=>{const next=event.key==='ArrowRight'?(index+1)%courseTabs.length:event.key==='ArrowLeft'?(index+courseTabs.length-1)%courseTabs.length:event.key==='Home'?0:event.key==='End'?courseTabs.length-1:null;if(next!==null && !attachmentBusy && !busy && !contentLoading){event.preventDefault();const target=courseTabs[next][0];selectCourseTab(target);document.getElementById(`${target}-tab`)?.focus();}}}><Icon aria-hidden="true"/><span>{!moduleMode&&id==='course-outline'?'Curriculum':label}</span>{Object.keys(errors).some(key=>courseErrorTab(key)===id) && <span className="pm-course-tab-error" aria-label="Contains validation errors"> !</span>}</button>)}</nav>}

            {!bulkReview && courseTabs.filter(([id])=>id!==courseTab).map(([id])=><div key={id} id={id} role="tabpanel" aria-labelledby={`${id}-tab`} hidden/>)}
            {(!bulkReview || selectedLesson===null) && <>
            {showCourseSection('course-info') && <section id="course-info" inert={!bulkReview && busy} className="pm-admin-panel pm-course-admin-section" role={bulkReview?undefined:"tabpanel"} aria-labelledby={bulkReview?undefined:"course-info-tab"}>
                <div className="pm-course-admin-section-heading"><h2>Course information</h2><p>Manage the course summary and full course description.</p>{optionalClassification && <p>Category and membership access can be set later, before publishing.</p>}</div>
                <div className="pm-course-admin-fields">
                    {locked && <div className="pm-course-admin-wide"><LockedNote locked={locked} unlocked={unlocked} onUnlock={() => setUnlocked(true)} language/></div>}
                    <label className="pm-admin-field pm-course-admin-wide"><span>Course title{hold && <LockedTag/>}</span><input required maxLength={180} readOnly={hold} value={value.title} onChange={e => update('title', e.target.value)}/>{fieldError('title')}</label>
                    <label className="pm-admin-field pm-course-admin-wide">
                        <span>Course summary</span>
                        <textarea required rows={3} maxLength={5000} value={value.summary} onChange={e => update('summary', e.target.value)} placeholder="Briefly describe what learners will gain." aria-describedby="course-summary-hint" aria-invalid={!!errors.summary}/>
                        <small id="course-summary-hint" className="pm-admin-hint">Shown on course cards and in the course header. Maximum 5,000 characters. Cards display up to four lines. {Array.from(value.summary).length}/5000</small>
                        {fieldError('summary')}
                    </label>
                    <div className="pm-course-admin-wide">
                        <LessonFormatField onUploadBusyChange={setEditorUploadBusy} courseId={course?.id} mediaScope="public" iconToolbar label="About this course" value={value.overview} rows={7} maxLength={10000} onChange={next=>update('overview',next)} error={errors.overview} errorKey="overview"/>
                        <small className="pm-admin-hint">Use headings, bold, italic, lists and font sizes. Formatting appears as you edit. Maximum 10,000 characters.</small>
                        {canAskAi && <AiTextEdit label="About this course" value={value.overview} maxLength={10000} disabled={busy} onApply={next=>update('overview',next)}/>}
                    </div>
                    <AdminChoice id="course-category" label="Category" disabled={hold && !!locked?.category} required={!optionalClassification} clearable={optionalClassification} value={value.category} options={dropdowns.course_category ?? []} onChange={next => update('category', next)} error={errors.category} errorKey="category"/>
                    <AdminChoice id="course-type" label="Course type" required value={value.presentation.type} options={['Professional development', 'Certification preparation'].map(value => ({value, label: value}))} onChange={next => setPresentation('type', next)} error={errors['presentation.type']} errorKey={'presentation.type'}/>
                    <AdminChoice id="course-level" label="Level" disabled={hold && !!locked?.level} required value={value.level} options={dropdowns.course_level ?? []} onChange={next => update('level', next)} error={errors.level} errorKey="level"/>
                    <label className="pm-admin-field"><span>Estimated study time (minutes)</span><input type="number" required min={1} max={100000} value={value.minutes} onChange={e => update('minutes', Number(e.target.value))}/>{fieldError('minutes')}</label>
                    <AdminChoice id="course-access" label="Membership access" required={!optionalClassification} clearable={optionalClassification} value={value.access_tier} options={(dropdowns.course_access ?? []).filter(item => ['free','paid','pro'].includes(item.value) && (!hold || !locked?.plan || PLAN_RANK[item.value] <= PLAN_RANK[locked.plan]))} onChange={next => update('access_tier', next as CourseInput['access_tier'])} error={errors.access_tier} errorKey="access_tier"/>
                    <label className="pm-admin-field"><span>Catalog order (lower appears first)</span><input type="number" min={0} max={100000} value={value.sort_order} onChange={e => update('sort_order', Number(e.target.value))}/>{fieldError('sort_order')}</label>
                    <div className="pm-course-admin-wide"><label className="pm-course-admin-publish"><input type="checkbox" checked={value.certificate_enabled} onChange={e => update('certificate_enabled', e.target.checked)}/><span><strong>Provide certificate after course completion</strong><small>Automatically issue one certificate when a member completes every lesson. Turning this off does not revoke certificates already earned.</small></span></label>{fieldError('certificate_enabled')}</div>
                    <div className="pm-course-cover-control pm-course-admin-wide">
                        {(coverPreview || (bulkReview?savedCover:course?.coverUrl)) && <div className="pm-course-admin-cover-preview"><img src={applicationUrl(coverPreview || (bulkReview?savedCover:course?.coverUrl) || undefined)} alt="Course cover preview"/></div>}
                        <div className="pm-course-cover-actions"><strong>Course cover image</strong><label className="pm-admin-button pm-admin-button-quiet"><ImagePlus size={17}/>{cover ? 'Choose another image' : course?.coverUrl ? 'Replace image' : 'Upload custom cover'}<input disabled={!canUpload} type="file" accept="image/jpeg,image/png,image/webp" className="pm-course-cover-input" onChange={e => setCover(e.target.files?.[0] ?? null)}/></label>{cover && <><small>{cover.name}</small><button type="button" className="pm-admin-button" onClick={() => setCover(null)}>Cancel selection</button></>}<small>JPG, PNG or WebP · up to 3 MB</small><small>{imageUploadGuidance.courseCover}</small>{fieldError('cover_image')}</div>
                    </div>
                    <label className="pm-admin-field pm-course-admin-wide"><span>Additional topic tags (one per line, optional)</span><textarea rows={3} value={value.presentation.tags.join('\n')} onChange={e => setPresentation('tags', e.target.value.split('\n'))}/>{fieldError('presentation.tags')}{value.presentation.tags.map((_, i) => fieldError(`presentation.tags.${i}`))}</label>
                    {value.presentation.source_course_id && <label className="pm-admin-field pm-course-admin-wide"><span>Workbook course ID</span><input readOnly value={value.presentation.source_course_id}/></label>}
                    <label className="pm-admin-field"><span>Who it’s for (optional)</span><textarea rows={3} maxLength={10000} value={value.presentation.audience ?? ''} onChange={e=>setPresentation('audience',e.target.value)}/>{fieldError('presentation.audience')}</label>
                    <label className="pm-admin-field"><span>Course language (optional){hold && !!locked?.language && <LockedTag/>}</span><input maxLength={50} readOnly={hold && !!locked?.language} value={languageText} onChange={e=>{setLanguageText(e.target.value);setPresentation('language',e.target.value);}} onBlur={()=>setLanguageText(courseLanguageLabel(languageText))} placeholder="e.g. English"/>{fieldError('presentation.language')}</label>
                    <label className="pm-admin-field pm-course-admin-wide"><span>Reference (optional)</span><textarea rows={3} maxLength={10000} value={value.presentation.source_attribution ?? ''} onChange={e=>setPresentation('source_attribution',e.target.value)} placeholder="Source, author, edition, reference URL or license"/>{fieldError('presentation.source_attribution')}</label>
                    <label className="pm-admin-field pm-course-admin-wide"><span>Course note (optional)</span><textarea rows={3} maxLength={10000} value={value.presentation.course_note ?? ''} onChange={e=>setPresentation('course_note',e.target.value)} placeholder="Additional notes or disclaimers about the course"/>{fieldError('presentation.course_note')}</label>
                </div>
            </section>}
            {showCourseSection('course-objectives') && <section id="course-objectives" inert={!bulkReview && busy} className="pm-admin-panel pm-course-admin-section" role={bulkReview?undefined:"tabpanel"} aria-labelledby={bulkReview?undefined:"course-objectives-tab"}>
                <div className="pm-course-admin-section-heading"><h2>Learning objectives</h2><p>What learners will be able to do after the course.</p></div>
                <div className="pm-course-admin-repeater">{value.objectives.map((objective, index) => <div className="pm-course-admin-repeat-line" key={index}>
                    <label className="pm-admin-field"><span>Objective {index + 1}</span><input required maxLength={300} value={objective} onChange={e => setObjective(index, e.target.value)}/>{fieldError(`objectives.${index}`)}</label>
                    <button type="button" title="Remove objective" aria-label={`Remove objective ${index + 1}`} className="pm-course-admin-remove" disabled={value.objectives.length === 1} onClick={() => update('objectives', value.objectives.filter((_, i) => i !== index))}><Trash2 size={17}/></button>
                </div>)}</div>
                {fieldError('objectives')}
                <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={value.objectives.length >= 30} onClick={() => update('objectives', [...value.objectives, ''])}><Plus size={16}/> Add objective</button>
            </section>}
            {showCourseSection('course-outline') && <section id="course-outline" inert={!bulkReview && busy} className="pm-admin-panel pm-course-admin-section" role={bulkReview?undefined:"tabpanel"} aria-labelledby={bulkReview?undefined:"course-outline-tab"}>
                <div className="pm-course-admin-section-heading pm-lesson-list-heading"><div><h2>{moduleMode?'Course modules':'Course curriculum'}</h2><p>{value.outline.length} {moduleMode?'modules':'sections'} · {moduleMode?'Expand a module to manage its lessons.':'Expand a section to edit its topics.'}</p></div><button type="button" className="pm-admin-button" disabled={busy || expandedSection===null} onClick={()=>setExpandedSection(null)}>Collapse all</button></div>
                <div className="pm-course-admin-repeater">{value.outline.map((section, index) => <div className="pm-course-admin-repeat-card pm-lesson-editor-card" key={index}>
                    <div className="pm-course-admin-repeat-card-head pm-lesson-editor-heading">
                        <button type="button" className="pm-admin-repeat-toggle pm-lesson-editor-toggle" aria-expanded={expandedSection===index} aria-controls={`curriculum-section-body-${index}`} disabled={busy} onClick={()=>setExpandedSection(expandedSection===index?null:index)}>{expandedSection===index?<ChevronDown size={18}/>:<ChevronRight size={18}/>}<span><strong>{index+1}. {section.title || (moduleMode?'Untitled module':'Untitled section')}</strong><small>{section.topics.length} {moduleMode?'lessons':section.topics.length===1?'topic':'topics'}</small></span>{Object.keys(errors).some(key=>key===`outline.${index}` || key.startsWith(`outline.${index}.`)) && <span className="pm-admin-error">Needs attention</span>}</button>
                        {expandedSection===index && moduleMode && <div className="pm-course-admin-row-actions"><button type="button" className="pm-admin-button" disabled={busy||index===0} onClick={()=>moveModule(index,index-1)}>Move up</button><button type="button" className="pm-admin-button" disabled={busy||index===value.outline.length-1} onClick={()=>moveModule(index,index+1)}>Move down</button><button type="button" className="pm-course-admin-remove" disabled={busy||value.outline.length===1||value.lessons.some(lesson=>lesson.module_id===section.module_id)} onClick={()=>removeModule(index)}><Trash2 size={16}/> Remove empty module</button></div>}
                        {expandedSection===index && !moduleMode && <button type="button" className="pm-course-admin-remove" disabled={busy || value.outline.length===1} onClick={()=>{update('outline',value.outline.filter((_,i)=>i!==index));setExpandedSection(null);}}><Trash2 size={16}/> Remove section</button>}
                    </div>
                    <div id={`curriculum-section-body-${index}`} className="pm-lesson-editor-body" hidden={expandedSection!==index}>{expandedSection===index && <>
                    <label className="pm-admin-field"><span>{moduleMode?'Module title':'Section title'}</span><input required maxLength={200} value={section.title} onChange={e => setSection(index, { title: e.target.value })}/>{fieldError(`outline.${index}.title`)}</label>
                    {moduleMode && <details className="pm-import-details"><summary>Module ID and order</summary><div className="pm-course-admin-fields"><label className="pm-admin-field"><span>Module ID</span><input readOnly value={section.module_id}/></label><label className="pm-admin-field"><span>Module order</span><input readOnly value={index+1}/></label></div></details>}
                    <label className="pm-admin-field"><span>Module summary (optional)</span><textarea rows={2} maxLength={10000} value={section.summary ?? ''} onChange={e => setSection(index, {summary:e.target.value})}/>{fieldError(`outline.${index}.summary`)}</label>
                    {moduleMode ? <div className="pm-course-admin-repeater"><h3 className="pm-admin-subheading">Lessons in this module</h3>{value.lessons.map((lesson,li)=>lesson.module_id===section.module_id?<div className="pm-course-admin-repeat-card-head pm-lesson-editor-heading" key={lesson.lesson_id}><span className="pm-admin-meta">{value.lessons.slice(0,li+1).filter(item=>item.module_id===section.module_id).length}. {lesson.title||'Untitled lesson'}</span><button type="button" className="pm-admin-button" onClick={()=>openModuleLesson(li)}>Edit lesson <ArrowRight size={16}/></button></div>:null)}<button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={value.lessons.length>=100||section.topics.length>=40} onClick={()=>addModuleLesson(section)}><Plus size={16}/> Add lesson</button>{fieldError(`outline.${index}.topics`)}</div> : <>{section.topics.map((topic, topicIndex) => <div className="pm-course-admin-repeat-line" key={topicIndex}>
                        <label className="pm-admin-field"><span>Topic {topicIndex + 1}</span><input required maxLength={200} value={topic} onChange={e => setSection(index, { topics: section.topics.map((t, i) => i === topicIndex ? e.target.value : t) })}/>{fieldError(`outline.${index}.topics.${topicIndex}`)}</label>
                        <button type="button" className="pm-course-admin-remove" aria-label={`Remove topic ${topicIndex + 1}`} disabled={section.topics.length === 1} onClick={() => setSection(index, { topics: section.topics.filter((_, i) => i !== topicIndex) })}><Trash2 size={16}/></button>
                    </div>)}
                    <button type="button" className="pm-admin-button" disabled={section.topics.length >= 40} onClick={() => setSection(index, { topics: [...section.topics, ''] })}><Plus size={16}/> Add topic</button></>}
                    </>}</div>
                </div>)}</div>
                {fieldError('outline')}
                <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={value.outline.length >= 40 || (moduleMode && value.lessons.length>=100)} onClick={() => {if(moduleMode){addModule();return;}setExpandedSection(value.outline.length);update('outline', [...value.outline, { title: '', topics: [''] }]);}}><Plus size={16}/> {moduleMode?'Add module':'Add section'}</button>
            </section>}
            </>}
            {(!bulkReview || selectedLesson!==null) && showCourseSection('course-lessons') && <section id="course-lessons" inert={!bulkReview && busy} className="pm-admin-panel pm-course-admin-section" role={bulkReview?undefined:"tabpanel"} aria-labelledby={bulkReview?undefined:"course-lessons-tab"}>
                {!bulkReview && <div className="pm-course-admin-section-heading pm-lesson-list-heading"><div><h2>Lessons &amp; lectures</h2><p>{value.lessons.length} {value.lessons.length === 1 ? 'lesson' : 'lessons'} · Expand a lesson to edit its content, questions and resources.</p></div><button type="button" className="pm-admin-button" disabled={busy || contentLoading || attachmentBusy || expandedLesson===null} onClick={()=>setExpandedLesson(null)}>Collapse all</button></div>}
                <div className="pm-course-admin-repeater">{value.lessons.map((lesson, index) => bulkReview && index!==selectedLesson ? null : <Fragment key={lesson.uid ?? lesson.lesson_id ?? index}>{!bulkReview && moduleMode && (index===0||value.lessons[index-1].module_id!==lesson.module_id) && <h3 className="pm-admin-subheading">{value.outline.find(module=>module.module_id===lesson.module_id)?.title || 'Untitled module'}</h3>}<div className={`pm-course-admin-repeat-card${bulkReview ? '' : ' pm-lesson-editor-card'}`} key={lesson.uid ?? lesson.lesson_id ?? index}>
                    {bulkReview ? <div className="pm-course-admin-repeat-card-head"><strong>{index+1}. {lesson.title}</strong>{moduleMode&&<button type="button" className="pm-course-admin-remove" disabled={value.lessons.length===1||busy} onClick={()=>{if(window.confirm('Remove this lesson from the draft?'))removeLesson(index);}}><Trash2 size={16}/> Remove lesson</button>}</div> : <div className="pm-course-admin-repeat-card-head pm-lesson-editor-heading">
                        <button type="button" className="pm-admin-repeat-toggle pm-lesson-editor-toggle" aria-expanded={expandedLesson===index} aria-controls={`lesson-editor-body-${index}`} disabled={busy || contentLoading || attachmentBusy} onClick={()=>{setExpandedLesson(expandedLesson===index ? null : index);setReviewTab('Lesson details');setContentOpen(false);}}>{expandedLesson===index ? <ChevronDown size={18}/> : <ChevronRight size={18}/>}<span><strong>{index+1}. {lesson.title || 'Untitled lesson'}</strong>{lesson.section_title && <small>{lesson.section_title}</small>}</span>{Object.keys(errors).some(key=>key.startsWith(`lessons.${index}.`) || key===`lessons.${index}`) && <span className="pm-admin-error">Needs attention</span>}</button>
                        {expandedLesson===index && <div className="pm-course-admin-row-actions"><button type="button" className="pm-admin-button" disabled={busy || contentLoading || attachmentBusy || index===0 || (moduleMode && value.lessons[index-1]?.module_id!==lesson.module_id)} onClick={()=>moveLesson(index,index-1)}>Move up</button><button type="button" className="pm-admin-button" disabled={busy || contentLoading || attachmentBusy || index===value.lessons.length-1 || (moduleMode && value.lessons[index+1]?.module_id!==lesson.module_id)} onClick={()=>moveLesson(index,index+1)}>Move down</button><button type="button" className="pm-course-admin-remove" disabled={busy || contentLoading || attachmentBusy || value.lessons.length===1} onClick={()=>removeLesson(index)}><Trash2 size={16}/> Remove lesson</button></div>}
                    </div>}
                    <div id={bulkReview?undefined:`lesson-editor-body-${index}`} hidden={!bulkReview && expandedLesson!==index} className="pm-lesson-editor-body">
                    {(bulkReview || expandedLesson===index) && <>
                    {!bulkReview && <>
                        <nav className="pm-course-content-tabs pm-lesson-editor-tabs" aria-label={`Lesson ${index+1} editing sections`}>{reviewTabs.map(tab=>{
                            const Icon=lessonViewIcons[tab];
                            const managerTab=lesson.uid?(tab==='Knowledge check'?'questions':tab==='Resources'?'resources':null):null;
                            const currentManager=!!lesson.uid&&contentOpen&&lessonContent?.initialLesson===lesson.uid;
                            const active=managerTab?currentManager&&lessonContent?.initialTab===managerTab:currentManager?tab==='References'&&lessonContent?.initialTab==='references':reviewTab===tab;
                            const unpublished=!!lesson.uid&&!!liveUpdate?.newLessons.includes(lesson.uid);
                            const unavailable=!!managerTab&&(unpublished||!savedLessons.get(lesson.uid!)?.section_title||(managerTab==='questions'&&!savedLessons.get(lesson.uid!)?.topic_title));
                            return <button key={tab} type="button" aria-label={tab==='Knowledge check'?'Manage lesson questions':tab==='Resources'?'Manage lesson resources':undefined} aria-pressed={active} className={active?'is-active':''} disabled={busy||contentLoading||attachmentBusy||unavailable} onClick={()=>{setReviewTab(tab);if(managerTab){openLessonContent(managerTab,lesson.uid);return;}setContentOpen(false);}}><Icon aria-hidden="true"/><span>{tab}</span></button>;
                        })}</nav>
                        {contentLoading && <p role="status" className="pm-admin-meta">Loading lesson content…</p>}
                        {contentError && <p role="alert" className="pm-admin-error">{contentError}</p>}
                        {(!course || !lesson.uid) && reviewTab==='Resources' && <p className="pm-admin-meta">Save the lesson before uploading downloadable documents.</p>}
                        {lesson.uid && !savedLessons.get(lesson.uid)?.topic_title && <p className="pm-admin-meta">Save the lesson’s curriculum assignment to manage its questions.</p>}
                        {lesson.uid && liveUpdate?.newLessons.includes(lesson.uid) && <p className="pm-admin-meta">This lesson is not published yet. You can add questions and files to it after you publish the update.</p>}
                        {lesson.uid && liveUpdate?.live && !liveUpdate.newLessons.includes(lesson.uid) && contentOpen && lessonContent?.initialLesson===lesson.uid && <p className="pm-admin-meta"><strong>Questions and files go live as soon as you save them.</strong> Everything else waits until you publish the update.</p>}
                    </>}
                    {(!contentOpen || bulkReview || !lesson.uid || lessonContent?.initialLesson!==lesson.uid) && <>
                    {showTab('Lesson details') && <>
                    <label className="pm-admin-field"><span>Lesson title</span><input required maxLength={200} value={lesson.title} onChange={e => setLesson(index, { title: e.target.value })}/>{fieldError(`lessons.${index}.title`)}</label>
                    {moduleMode ? <><AdminChoice id={`lesson-module-${index}`} label="Module" required value={lesson.module_id??''} options={value.outline.map(module=>({value:module.module_id!,label:module.title||'Untitled module'}))} onChange={module_id=>setLesson(index,{module_id})} error={errors[`lessons.${index}.module_id`]} errorKey={`lessons.${index}.module_id`}/>{fieldError(`lessons.${index}.topic_title`)}</> : <div className="pm-course-admin-fields">
                        <AdminChoice id={`lesson-section-${index}`} label="Curriculum section" clearable value={lesson.section_title ?? ''} options={value.outline.filter(item => item.title.trim()).map(item => ({value: item.title, label: item.title}))} onChange={next => setLesson(index, {section_title: next, topic_title: ''})} error={errors[`lessons.${index}.section_title`]} errorKey={`lessons.${index}.section_title`}/>
                        <AdminChoice id={`lesson-topic-${index}`} label="Curriculum topic" value={lesson.topic_title ?? ''} disabled={!lesson.section_title} options={[...new Set(value.outline.find(item => item.title === lesson.section_title)?.topics.filter(topic => topic.trim()) ?? [])].map(value => ({value, label: value}))} onChange={next => setLesson(index, {topic_title: next})} error={errors[`lessons.${index}.topic_title`]} errorKey={`lessons.${index}.topic_title`}/>
                    </div>}

                    </>}
                    {showTab('Reading') && <>
                    <LessonFormatField iconToolbar label="Reading content" onUploadBusyChange={setEditorUploadBusy} courseId={course?.id} value={readingEditorText(lesson)} rows={12} maxLength={408240} onChange={text=>setLesson(index,readingEditorPatch(text))} error={errors[`lessons.${index}.body`] ?? Object.entries(errors).find(([key])=>key.startsWith(`lessons.${index}.reading_sections.`))?.[1]} errorKey={`lessons.${index}.body`}/>
                    {canAskAi && <AiTextEdit key={lesson.uid??index} label="Reading content" value={readingEditorText(lesson)} maxLength={408240} disabled={busy} onApply={text=>setLesson(index,readingEditorPatch(text))}/>}
                    <p className="pm-admin-meta">Use Heading to separate reading topics and Subheading for smaller headings. Existing question links use heading order.</p>
                    {Object.keys(errors).filter(key=>key.startsWith(`lessons.${index}.reading_sections`)).map(key=><Fragment key={key}>{fieldError(key)}</Fragment>)}
                    </>}
                    {showTab('Lesson details') && <>
                    <div className="pm-course-admin-repeat-card"><h3 className="pm-admin-subheading">Lesson image (optional)</h3>
                        <CourseFileUpload label="Upload image" imageKind="lesson" file={lesson._imageFile??null} accept=".jpg,.jpeg,.png,.webp" formats="JPG, PNG or WebP" maxMb={3} chooseLabel="Choose image" disabled={busy||!canUpload} onChange={file=>setLesson(index,{_imageFile:file})}/>{fieldError(`lesson_images.${index}`)}
                        {lesson.image_path && !lesson._imageFile && <div className="pm-course-cover-actions"><span className="pm-admin-meta">Uploaded lesson image</span><button type="button" className="pm-admin-button pm-admin-button-quiet" aria-label="Remove uploaded image" title="Remove uploaded image" onClick={()=>setLesson(index,{image_path:null})}><Trash2 size={17}/></button></div>}
                        <label className="pm-admin-field"><span>Or image URL (HTTPS)</span><input type="url" maxLength={2000} value={lesson.image_url??''} disabled={!!lesson._imageFile} onChange={event=>setLesson(index,{image_url:event.target.value,image_path:null})}/>{fieldError(`lessons.${index}.image_url`)}</label>
                        {fieldError(`lessons.${index}.image_path`)}
                    </div>
                    <AdminChoice id={`lesson-type-${index}`} label="Lesson type" value={lesson.lesson_type??(lesson.video_url?'mixed':'reading')} options={[{value:'reading',label:'Reading only'},{value:'video',label:'Video'},{value:'mixed',label:'Video & reading'}]} onChange={next=>{if(next==='reading'&&(lesson.video_url||lesson.video_seconds||lesson.transcript)){if(!window.confirm('Remove the video URL, duration and transcript from this lesson?'))return;setLesson(index,{lesson_type:'reading',video_url:'',video_seconds:null,transcript:''});return;}setLesson(index,{lesson_type:next as Lesson['lesson_type']});}} error={errors[`lessons.${index}.lesson_type`]} errorKey={`lessons.${index}.lesson_type`}/>{bulkReview && <><label className="pm-admin-field"><span>Reading time in minutes</span><input type="number" min={1} max={600} value={lesson.read_minutes??''} onChange={e=>setLesson(index,{read_minutes:e.target.value?Number(e.target.value):null})}/>{fieldError(`lessons.${index}.read_minutes`)}</label><LessonFormatField onUploadBusyChange={setEditorUploadBusy} courseId={course?.id} label="Lesson learning outcomes" value={lesson.learning_outcome??''} maxLength={10000} rows={3} onChange={learning_outcome=>setLesson(index,{learning_outcome})} error={errors[`lessons.${index}.learning_outcome`]} errorKey={`lessons.${index}.learning_outcome`}/><details className="pm-import-details" open><summary>Video and transcript</summary><label className="pm-admin-field"><span>Video URL</span><input type="url" value={lesson.video_url??''} maxLength={2000} onChange={e=>setLesson(index,{video_url:e.target.value,...(e.target.value&&(!lesson.lesson_type||lesson.lesson_type==='reading')?{lesson_type:'mixed' as const}:{})})}/>{fieldError(`lessons.${index}.video_url`)}</label><label className="pm-admin-field"><span>Video duration in seconds</span><input type="number" min={1} max={86400} value={lesson.video_seconds??''} onChange={e=>setLesson(index,{video_seconds:e.target.value?Number(e.target.value):null})}/>{fieldError(`lessons.${index}.video_seconds`)}</label><LessonFormatField onUploadBusyChange={setEditorUploadBusy} courseId={course?.id} label="Transcript" value={lesson.transcript??''} rows={4} maxLength={10000} onChange={transcript=>setLesson(index,{transcript})} error={errors[`lessons.${index}.transcript`]} errorKey={`lessons.${index}.transcript`}/></details><details className="pm-import-details" open><summary>Record IDs and order</summary><label className="pm-admin-field"><span>Lesson ID</span><input readOnly value={lesson.lesson_id??bulkReview.sourceIds?.[lesson.uid??'']?.lessonId??lesson.uid??''}/></label><label className="pm-admin-field"><span>Module ID</span><input readOnly value={lesson.module_id??bulkReview.sourceIds?.[lesson.uid??'']?.moduleId??lesson.section_title??''}/></label><label className="pm-admin-field"><span>Lesson order</span><input key={`${lesson.uid}-${index}`} type="number" min={1} max={value.lessons.filter(item=>moduleMode?item.module_id===lesson.module_id:item.section_title===lesson.section_title).length} defaultValue={value.lessons.slice(0,index+1).filter(item=>moduleMode?item.module_id===lesson.module_id:item.section_title===lesson.section_title).length} onBlur={e=>{const position=Number(e.target.value);reorderLesson(index,position);e.target.value=String(position>=1&&position<=value.lessons.filter(item=>moduleMode?item.module_id===lesson.module_id:item.section_title===lesson.section_title).length&&Number.isInteger(position)?position:value.lessons.slice(0,index+1).filter(item=>moduleMode?item.module_id===lesson.module_id:item.section_title===lesson.section_title).length);}}/></label></details></>}
                    {!bulkReview && <>
                    {moduleMode && <details className="pm-import-details"><summary>Lesson ID and order</summary><div className="pm-course-admin-fields"><label className="pm-admin-field"><span>Lesson ID</span><input readOnly value={lesson.lesson_id}/></label><label className="pm-admin-field"><span>Lesson order</span><input readOnly value={value.lessons.slice(0,index+1).filter(item=>item.module_id===lesson.module_id).length}/></label></div></details>}
                    <label className="pm-admin-field"><span>Video URL (optional for reading lessons · HTTPS direct video link)</span><input type="url" maxLength={2000} value={lesson.video_url ?? ''} onChange={e => setLesson(index, { video_url: e.target.value, ...(e.target.value&&(!lesson.lesson_type||lesson.lesson_type==='reading')?{lesson_type:'mixed' as const}:{}) })}/>{fieldError(`lessons.${index}.video_url`)}</label>
                    {([['learning_outcome', 'Learning outcome', 10000], ['reading_heading', 'Reading heading', 200], ['transcript', 'Video transcript', 10000]] as const).filter(([field])=>!moduleMode||field!=='reading_heading').map(([field, label, max]) => field==='reading_heading'?<label className="pm-admin-field" key={field}><span>{label} (optional)</span><textarea rows={2} maxLength={max} value={lesson[field] ?? ''} onChange={e => setLesson(index, { [field]: e.target.value })}/>{fieldError(`lessons.${index}.${field}`)}</label>:<LessonFormatField onUploadBusyChange={setEditorUploadBusy} courseId={course?.id} key={field} label={`${label} (optional)`} rows={field==='transcript'?4:3} maxLength={max} value={lesson[field]??''} onChange={text=>setLesson(index,{[field]:text})} error={errors[`lessons.${index}.${field}`]} errorKey={`lessons.${index}.${field}`}/>)}
                    <div className="pm-course-admin-fields">{([['read_minutes','Reading minutes',600],['video_seconds','Video duration (seconds)',86400]] as const).map(([field,label,max]) => <label key={field} className="pm-admin-field"><span>{label} (optional)</span><input type="number" min={1} max={max} value={lesson[field] ?? ''} onChange={e => setLesson(index,{[field]:e.target.value ? Number(e.target.value) : null})}/>{fieldError(`lessons.${index}.${field}`)}</label>)}</div>
                    </>}
                    </>}
                    {showTab('Practice scenario') && <div className="pm-course-admin-repeat-card"><div className="pm-course-admin-section-heading"><h3 className="pm-admin-subheading">Practice scenario</h3><p>One optional lesson exercise with a sample answer. Separate from scored knowledge checks.</p></div>{lesson.practice_scenario ? <><label className="pm-admin-field"><span>Practice question</span><textarea rows={4} maxLength={6000} value={lesson.practice_scenario.question} onChange={e=>setLesson(index,{practice_scenario:{...lesson.practice_scenario!,question:e.target.value}})}/>{fieldError(`lessons.${index}.practice_scenario.question`)}</label><label className="pm-admin-field"><span>Sample answer</span><textarea rows={4} maxLength={6000} value={lesson.practice_scenario.answer} onChange={e=>setLesson(index,{practice_scenario:{...lesson.practice_scenario!,answer:e.target.value}})}/>{fieldError(`lessons.${index}.practice_scenario.answer`)}</label><button type="button" className="pm-course-admin-remove" onClick={()=>setLesson(index,{practice_scenario:null})}><Trash2 size={16}/> Remove practice scenario</button></> : <button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={()=>setLesson(index,{practice_scenario:{question:'',answer:''}})}><Plus size={16}/> Add practice scenario</button>}{fieldError(`lessons.${index}.practice_scenario`)}</div>}
                    {showTab('Cue cards') && <div className="pm-course-admin-repeat-card"><div className="pm-course-admin-section-heading"><h3 className="pm-admin-subheading">Cue cards ({lesson.cue_cards?.length ?? 0})</h3><p>Cards appear in the listed order. Add up to 60 per lesson.</p></div>{lesson.cue_cards === undefined && !!lesson.faq?.length && <button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={() => setLesson(index, {cue_cards: lesson.faq!.map(pair => ({...pair}))})}>Copy existing lesson Q&amp;A to cue cards</button>}{(lesson.cue_cards ?? []).map((pair, ci) => <div key={ci} className="pm-course-admin-repeat-card"><label className="pm-admin-field"><span>Question</span><input required aria-invalid={!!errors[`lessons.${index}.cue_cards.${ci}.question`] || undefined} aria-describedby={errors[`lessons.${index}.cue_cards.${ci}.question`] ? `lessons.${index}.cue_cards.${ci}.question-error` : undefined} maxLength={10000} value={pair.question} onChange={e => setLesson(index,{cue_cards:lesson.cue_cards!.map((item,i) => i===ci ? {...item,question:e.target.value} : item)})}/>{fieldError(`lessons.${index}.cue_cards.${ci}.question`)}</label><label className="pm-admin-field"><span>Answer</span><textarea required aria-invalid={!!errors[`lessons.${index}.cue_cards.${ci}.answer`] || undefined} aria-describedby={errors[`lessons.${index}.cue_cards.${ci}.answer`] ? `lessons.${index}.cue_cards.${ci}.answer-error` : undefined} rows={3} maxLength={10000} value={pair.answer} onChange={e => setLesson(index,{cue_cards:lesson.cue_cards!.map((item,i) => i===ci ? {...item,answer:e.target.value} : item)})}/>{fieldError(`lessons.${index}.cue_cards.${ci}.answer`)}</label><button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={() => setLesson(index,{cue_cards:lesson.cue_cards!.filter((_,i) => i!==ci)})}>Remove card</button></div>)}<button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={(lesson.cue_cards?.length ?? 0)>=60} onClick={() => setLesson(index,{cue_cards:[...(lesson.cue_cards ?? []),{question:'',answer:''}]})}>Add cue card</button>{fieldError(`lessons.${index}.cue_cards`)}</div>}
                    {showTab('Glossary') && <LessonGlossaryEditor entries={lesson.glossary ?? []} index={index} errors={errors} disabled={busy || attachmentBusy} onChange={glossary => setLesson(index, {glossary})}/>}
                    {showTab('Key takeaways') && <LessonTakeawayEditor types={dropdowns.course_takeaway_type ?? []} lesson={lesson} index={index} courseId={course?.id} errors={errors} disabled={attachmentBusy} onUploadBusyChange={setEditorUploadBusy} onChange={change=>setValue(old=>({...old,lessons:old.lessons.map((item,i)=>i===index?{...item,takeaway_rows:change(lessonTakeawayRows(item))}:item)}))}/>}
                    {showTab('References') && <div className="pm-course-admin-repeat-card"><h3 className="pm-admin-subheading">Source references</h3><p className="pm-admin-meta">Cite the source title and page, chapter or other locator. Use References for source citations and source links. Use Resources for supplementary materials.</p>{lesson.reference_citations!==undefined ? <>{lesson.reference_citations.map((row,ri)=><div className="pm-course-admin-repeat-card" key={ri}><div className="pm-course-admin-repeat-card-head"><strong>Reference {ri+1}</strong><button type="button" className="pm-course-admin-remove" onClick={()=>updateCitations(index,lesson.reference_citations!.filter((_,i)=>i!==ri))}><Trash2 size={16}/> Remove</button></div><label className="pm-admin-field"><span>Source title</span><input maxLength={200} value={row.source_title} onChange={e=>updateCitations(index,lesson.reference_citations!.map((item,i)=>i===ri?{...item,source_title:e.target.value}:item))}/>{fieldError(`lessons.${index}.reference_citations.${ri}.source_title`)}</label><label className="pm-admin-field"><span>Source locator (optional)</span><textarea rows={2} maxLength={2000} value={row.source_locator??''} onChange={e=>updateCitations(index,lesson.reference_citations!.map((item,i)=>i===ri?{...item,source_locator:e.target.value}:item))}/>{fieldError(`lessons.${index}.reference_citations.${ri}.source_locator`)}</label></div>)}<button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={lesson.reference_citations.length>=30} onClick={()=>updateCitations(index,[...lesson.reference_citations!,{source_title:'',source_locator:''}])}><Plus size={16}/> Add source reference</button></>:<><label className="pm-admin-field"><span>Learning references</span><textarea rows={3} maxLength={5000} value={lesson.references??''} onChange={e=>setLesson(index,{references:e.target.value})}/></label>{<button type="button" className="pm-admin-button" onClick={()=>{const rows=(lesson.references??'').split('\n').filter(line=>line.trim()).map(line=>{const separator=line.indexOf(' — ');return separator<0?{source_title:line,source_locator:''}:{source_title:line.slice(0,separator),source_locator:line.slice(separator+3)};});if(rows.some(row=>row.source_title.length>200||row.source_locator.length>2000)||rows.length>30){setErrors(old=>({...old,[`lessons.${index}.references`]:'Shorten each source title to 200 characters and locator to 2,000 before converting.'}));return;}updateCitations(index,rows.length?rows:[{source_title:'',source_locator:''}]);setErrors(old=>{const next={...old};delete next[`lessons.${index}.references`];return next;});}}>{lesson.references?.trim()?'Convert to structured references':'Add structured source reference'}</button>}</>}{fieldError(`lessons.${index}.references`)}{fieldError(`lessons.${index}.reference_citations`)}</div>}
                    {!bulkReview && showTab('References') && lesson.uid && <button type="button" aria-label="Manage lesson references" className="pm-admin-button pm-admin-button-quiet" disabled={busy||contentLoading||attachmentBusy||!savedLessons.get(lesson.uid)?.section_title} onClick={()=>openLessonContent('references',lesson.uid)}><ExternalLink size={16}/> Manage reference links</button>}
                    {showTab('References') && (bulkReview || !lesson.uid) && <LessonReferenceLinks allowLinks lessonIndex={index} errors={errors} canAttach={!!lesson.section_title && !!lesson.topic_title} links={lesson.reference_links ?? []} onChange={reference_links => setLesson(index, { reference_links })}/>}
                    {showTab('Resources') && (bulkReview || !lesson.uid) && <LessonReferenceLinks allowLinks={(dropdowns.course_resource_kind ?? []).some(option => option.value === 'link')} lessonIndex={index} errors={errors} canAttach={!!lesson.section_title && !!lesson.topic_title} resource links={lesson.resource_links ?? []} onChange={resource_links => setLesson(index, { resource_links })}/>}
                    {bulkReview && showTab('Resources') && <div className="pm-course-admin-repeat-card"><div className="pm-course-admin-section-heading"><h3 className="pm-admin-subheading">Downloadable documents</h3><p>Attach lesson documents. New files are uploaded when you save the draft.</p></div>{documents.filter(doc=>doc.lesson_uid===lesson.uid).map(doc=><div key={doc.id} className="pm-course-admin-repeat-card"><strong>{doc.title}</strong><small>{doc.original_name} · {doc.is_published?'Available on publication':'Hidden'}</small></div>)}{documents.some(doc=>doc.lesson_uid===lesson.uid)&&<p className="pm-admin-meta">Manage previously saved files in the regular course editor after saving the draft. {course && lesson.uid && <a className="pm-admin-button pm-admin-button-quiet" href={applicationUrl(`/admin/learning/courses/${course.id}/edit?tab=resources&lesson=${encodeURIComponent(lesson.uid)}&editor_section=course-lessons`)}>Manage saved documents</a>}</p>}{(lesson._documents??[]).map((doc,i)=>{const key=`draft_documents.${index}.${i}`;const patch=(next:Partial<DraftDocument>)=>setLesson(index,{_documents:lesson._documents!.map((item,j)=>j===i?{...item,...next}:item)});return <div key={i} className="pm-course-admin-repeat-card"><div className="pm-course-admin-repeat-card-head"><strong>Document {i+1}</strong><button type="button" className="pm-course-admin-remove" onClick={()=>setLesson(index,{_documents:lesson._documents!.filter((_,j)=>i!==j)})}><Trash2 size={16}/> Remove</button></div><label className="pm-admin-field"><span>Title</span><input maxLength={200} value={doc.title} onChange={e=>patch({title:e.target.value})}/>{fieldError(`${key}.title`)}</label><label className="pm-admin-field"><span>Description (optional)</span><textarea maxLength={10000} rows={2} value={doc.description} onChange={e=>patch({description:e.target.value})}/>{fieldError(`${key}.description`)}</label><CourseFileUpload label="Document" file={doc.file} accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx" formats="PDF, Word, PowerPoint or Excel" maxMb={10} chooseLabel="Choose document" disabled={busy||!canUpload} onChange={file=>patch({file,title:doc.title||file?.name.slice(0,200)||''})}/>{fieldError(`${key}.file`)}</div>;})}<button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={!canUpload||busy||!lesson.section_title||!lesson.topic_title||!(dropdowns.course_resource_kind??[]).some(option=>option.value==='file')||value.lessons.reduce((sum,item)=>sum+(item._documents?.length??0),0)>=20} onClick={()=>setLesson(index,{_documents:[...(lesson._documents??[]),{title:'',description:'',file:null}]})}><Plus size={16}/> Add document</button>{fieldError(`draft_documents.${index}`)}</div>}
                    {showTab('Knowledge check') && (bulkReview || !lesson.uid) && <LessonKnowledgeChecks questionTypes={dropdowns.question_type ?? []} lessonIndex={index} errors={errors} canAttach={!!lesson.section_title && !!lesson.topic_title} questions={lesson.knowledge_checks ?? []} readingSections={lesson.reading_sections ?? []} kinds={dropdowns.course_question_kind ?? []} difficulties={dropdowns.course_question_difficulty ?? []} onChange={knowledge_checks => setLesson(index, { knowledge_checks })}/>}
                    {showTab('Q&A') && <div className="pm-course-admin-repeat-card">
                        <div className="pm-course-admin-section-heading"><h3 className="pm-admin-subheading">Lesson Q&amp;A ({lesson.faq?.length ?? 0})</h3><p>Author questions and answers for learners. These are separate from cue cards and knowledge checks.</p></div>
                        {(lesson.faq ?? []).map((pair, qi) => <div key={qi} className="pm-course-admin-repeat-card">
                            <div className="pm-course-admin-repeat-card-head"><strong>Q&amp;A {qi+1}</strong><button type="button" className="pm-course-admin-remove" disabled={busy||attachmentBusy} onClick={()=>setLessonFaq(index,(lesson.faq??[]).filter((_,i)=>i!==qi))}><Trash2 size={16}/> Remove</button></div>
                            <label className="pm-admin-field"><span>Question</span><input required maxLength={10000} aria-invalid={!!errors[`lessons.${index}.faq.${qi}.question`]||undefined} value={pair.question} onChange={e=>setLessonFaq(index,(lesson.faq??[]).map((item,i)=>i===qi?{...item,question:e.target.value}:item))}/>{fieldError(`lessons.${index}.faq.${qi}.question`)}</label>
                            <label className="pm-admin-field"><span>Answer</span><textarea required rows={3} maxLength={10000} aria-invalid={!!errors[`lessons.${index}.faq.${qi}.answer`]||undefined} value={pair.answer} onChange={e=>setLessonFaq(index,(lesson.faq??[]).map((item,i)=>i===qi?{...item,answer:e.target.value}:item))}/>{fieldError(`lessons.${index}.faq.${qi}.answer`)}</label>
                        </div>)}
                        <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={busy||attachmentBusy||(lesson.faq?.length??0)>=20} onClick={()=>setLessonFaq(index,[...(lesson.faq??[]),{question:'',answer:''}])}><Plus size={16}/> Add lesson Q&amp;A</button>{fieldError(`lessons.${index}.faq`)}
                    </div>}
                    </>}
                    </>}
                    {!bulkReview && lesson.uid && lessonContent?.initialLesson===lesson.uid && <div hidden={!contentOpen || expandedLesson!==index} className="pm-lesson-manager-view">{savedLessons.get(lesson.uid)?.section_title!==lesson.section_title || savedLessons.get(lesson.uid)?.topic_title!==lesson.topic_title ? <p className="pm-admin-meta">Assignments use the saved curriculum until you save this course.</p> : null}{contentManager}</div>}
                    </div>
                </div></Fragment>)}</div>
                {!bulkReview && course && <div className="pm-course-admin-row-actions pm-lesson-content-actions"><button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={contentLoading || attachmentBusy || busy} onClick={()=>openLessonContent('questions')}>Manage shared course content</button>{contentLoading && expandedLesson===null && <span role="status" className="pm-admin-meta">Loading lesson content…</span>}</div>}
                {contentError && expandedLesson===null && <p role="alert" className="pm-admin-error">{contentError}</p>}
                {!bulkReview && contentOpen && lessonContent && (!lessonContent.initialLesson || !value.lessons.some(lesson=>lesson.uid===lessonContent.initialLesson)) && contentManager}
                {fieldError('lessons')}
                {!bulkReview && moduleMode && <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={busy||contentLoading||attachmentBusy} onClick={()=>{setContentOpen(false);setCourseTab('course-outline');}}><Plus size={16}/> Add lesson from modules</button>}
                {!bulkReview && !moduleMode && <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={busy || contentLoading || attachmentBusy || value.lessons.length >= 100} onClick={() => {setExpandedLesson(value.lessons.length);setContentOpen(false);update('lessons', [...value.lessons, { title: '', body: '' }]);}}><Plus size={16}/> Add lesson</button>}
            </section>}
            {!bulkReview && courseTab==='course-resources' && <section id="course-resources" inert={!bulkReview && busy} className="pm-admin-panel pm-course-admin-section" role="tabpanel" aria-labelledby="course-resources-tab">
                <div className="pm-course-admin-section-heading"><h2>Course resources</h2><p>Upload files or add links for individual lessons. Published resources also appear together on the course details page.</p></div>
                {!course?<p className="pm-admin-meta">Save the course and its lessons first to add resources.</p>:<>
                    {!course.lessons.some(lesson=>lesson.uid&&lesson.section_title)&&<p className="pm-admin-meta">Save lessons with a curriculum module before uploading resources.</p>}
                    {contentLoading&&<p role="status" className="pm-admin-meta">Loading resources…</p>}
                    {contentError&&<div role="alert" className="pm-admin-notice pm-admin-notice-error">{contentError} <button type="button" className="pm-admin-button" onClick={()=>openLessonContent('resources',undefined,true)}>Retry</button></div>}
                    {contentOpen&&lessonContent?.initialTab==='resources'&&<LessonContentManager key={`resource-hub-${lessonContent.initialLesson??'all'}`} {...lessonContent} course={course} dropdowns={dropdowns} resourceHub onBusyChange={setAttachmentBusy} onClose={()=>selectCourseTab('course-lessons')}/>}
                </>}
            </section>}
            {(!bulkReview||selectedLesson===null) && <>
            {showCourseSection('course-provider') && <section id="course-provider" inert={!bulkReview && busy} className="pm-admin-panel pm-course-admin-section" role={bulkReview?undefined:"tabpanel"} aria-labelledby={bulkReview?undefined:"course-provider-tab"}>
                <div className="pm-course-admin-section-heading"><h2>Course provider</h2><p>Shown in the provider card on the course details page.</p></div>
                <label className="pm-admin-field"><span>Provider name</span><input value={value.presentation.provider_name} maxLength={120} onChange={e => setPresentation('provider_name', e.target.value)}/>{fieldError('presentation.provider_name')}</label>
                <label className="pm-admin-field"><span>Provider description</span><textarea rows={3} value={value.presentation.provider_description} maxLength={10000} onChange={e => setPresentation('provider_description', e.target.value)}/>{fieldError('presentation.provider_description')}</label>
            </section>}
            {([{field: 'faq', title: 'Q&A', hint: 'Optional course-specific questions and answers. Only entries you add or import are shown to learners.', max: 20}] as const).map(({field, title, hint, max}) => showCourseSection(`course-${field}`) && <section role={bulkReview?undefined:'tabpanel'} aria-labelledby={bulkReview?undefined:`course-${field}-tab`} id={`course-${field}`} inert={!bulkReview && busy} className="pm-admin-panel pm-course-admin-section" key={field}>
                <div className="pm-course-admin-section-heading"><h2>{title}</h2><p>{hint}</p></div>
                {value.presentation[field].map((pair, index) => <div className="pm-course-admin-repeat-card" key={index}>
                    <div className="pm-course-admin-repeat-card-head"><strong>Question {index+1}</strong><button type="button" className="pm-course-admin-remove" onClick={() => setPresentation(field, value.presentation[field].filter((_, i) => i !== index))}><Trash2 size={16}/> Remove</button></div>
                    <label className="pm-admin-field"><span>Question</span><input value={pair.question} maxLength={10000} onChange={e => setPresentation(field, value.presentation[field].map((item, i) => i === index ? {...item, question: e.target.value} : item))}/>{fieldError(`presentation.${field}.${index}.question`)}</label>
                    <label className="pm-admin-field"><span>Answer</span><textarea rows={3} value={pair.answer} maxLength={10000} onChange={e => setPresentation(field, value.presentation[field].map((item, i) => i === index ? {...item, answer: e.target.value} : item))}/>{fieldError(`presentation.${field}.${index}.answer`)}</label>
                </div>)}
                {fieldError(`presentation.${field}`)}
                <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={value.presentation[field].length >= max} onClick={() => setPresentation(field, [...value.presentation[field], {question: '', answer: ''}])}><Plus size={16}/> Add question</button>
            </section>)}
            {showCourseSection('course-practice_examples') && <section id="course-practice_examples" inert={!bulkReview && busy} className="pm-admin-panel pm-course-admin-section" role={bulkReview?undefined:'tabpanel'} aria-labelledby={bulkReview?undefined:'course-practice_examples-tab'}>
                <PublicPracticeEditor questionTypes={dropdowns.question_type ?? []} examples={value.presentation.practice_examples} onChange={next=>setPresentation('practice_examples',next)} error={fieldError} kinds={dropdowns.course_question_kind??[]} difficulties={dropdowns.course_question_difficulty??[]}/>
            </section>}
            {showCourseSection('course-practice-settings') && <section id="course-practice-settings" inert={!bulkReview && busy} className="pm-admin-panel pm-course-admin-section" role={bulkReview?undefined:"tabpanel"} aria-labelledby={bulkReview?undefined:"course-practice-settings-tab"}>
                <div className="pm-course-admin-section-heading"><h2>Course practice settings</h2><p>Configure the separate course practice session. Lesson knowledge checks are available independently.</p></div>
                <label className="pm-course-admin-publish"><input type="checkbox" checked={value.practice_enabled} onChange={e => update('practice_enabled', e.target.checked)}/><span><strong>Enable course practice</strong></span></label>{fieldError('practice_enabled')}
                <div className="pm-course-admin-fields"><label className="pm-admin-field"><span>Questions per practice session</span><input type="number" min={1} max={100} value={value.practice_question_count} onChange={e => update('practice_question_count', Number(e.target.value))}/>{fieldError('practice_question_count')}</label><label className="pm-admin-field"><span>Practice duration (minutes)</span><input type="number" min={1} max={240} value={value.practice_duration_minutes} onChange={e => update('practice_duration_minutes', Number(e.target.value))}/>{fieldError('practice_duration_minutes')}</label></div>
            </section>}
            </>}
            {unboundErrorKeys.some(key => errors[key]) && <div data-course-error-fallback className="pm-admin-notice pm-admin-notice-error" role="alert"><ul>{unboundErrorKeys.filter(key => errors[key]).map(key => <li key={key}>{key.startsWith('lessons.') ? `${key}: ` : ''}{errors[key]}</li>)}</ul></div>}
            {canPublish && !bulkReview && showCourseSection('course-publication') && <section id="course-publication" role="tabpanel" aria-labelledby="course-publication-tab" inert={!bulkReview && busy} className="pm-admin-panel pm-course-admin-section">
                <label className="pm-course-admin-publish"><input type="checkbox" checked={value.is_published} onChange={e => update('is_published', e.target.checked)}/><span><strong>Publish this course</strong><small>Allow members to discover and enroll in this course.</small></span></label>{fieldError('is_published')}
            </section>}
            {!bulkReview && <div className="pm-admin-panel pm-course-admin-savebar"><span role="status" className={saved || flash?.status ? "pm-admin-meta pm-course-save-success" : "pm-admin-meta"}>{busy ? 'Saving changes…' : saved || flash?.status || (liveUpdate ? 'Saving does not change what learners see. Publish the update when it is ready.' : 'Save changes to all course sections.')}</span><div className="pm-course-admin-footer-actions"><Link className="pm-admin-button" href={applicationUrl("/admin/learning/courses")} aria-disabled={busy || contentLoading || attachmentBusy} onClick={event=>{if(busy || contentLoading || attachmentBusy) event.preventDefault();}}>Cancel</Link><button type="submit" form="course-editor-submit" className="pm-admin-button pm-admin-button-primary" disabled={busy || contentLoading || attachmentBusy}><Save size={17}/>{busy ? 'Saving…' : isEditing ? 'Save changes' : 'Create course'}</button></div>
            </div>}
            {bulkReview && <><div role="status" className="pm-admin-meta">{saved}</div><div className="pm-import-actions"><button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={busy||attachmentBusy} onClick={()=>void reviewSave(false)}>{busy?'Saving…':'Save draft'}</button>{canPublish ? <button type="button" className="pm-admin-button pm-admin-button-primary" disabled={busy||attachmentBusy} onClick={()=>void reviewSave(true)}>Continue to final review <ArrowRight size={16}/></button> : <Link className="pm-admin-button" href={applicationUrl("/admin/learning/courses")}>Back to course library</Link>}</div></>}
            </ReviewFields>
        </EditorContainer>
        </ReviewGrid>
        {bulkReview && preview && selectedLesson!==null && value.lessons[selectedLesson] && <DraftLessonPreview takeawayLabels={Object.fromEntries((dropdowns.course_takeaway_type ?? []).map(option=>[option.value,option.label]))} lesson={value.lessons[selectedLesson]} position={selectedLesson+1} close={()=>setPreview(false)}/>}
    </AdminLayout>;
}
