import { plainFormattedText } from '@/components/learning/readingFormattingRanges';
import { Plus, Trash2 } from 'lucide-react';
import { AdminChoice } from '@/components/admin/AdminChoice';

const letters = ['A', 'B', 'C', 'D'] as const;
type Letter = typeof letters[number];
type Choice = { value: string; label: string };
export type KnowledgeCheckInput = {
    kind: string; difficulty: string; prompt: string;
    options: Record<Letter, string>; correct_option: Letter | '';
    explanation: string; incorrect_feedback?: string; revisit_section_order?: number | null; scenario_text: string; scenario_video_url: string;
};
export type ReferenceLinkInput = { title: string; url: string; description: string };
type SharedProps = { lessonIndex: number; errors: Record<string, string>; canAttach: boolean };
const fieldError = (errors: Record<string, string>, key: string) => errors[key] ? <small className="pm-admin-error" role="alert" id={`${key}-error`} data-course-error={key}>{errors[key]}</small> : null;

export function LessonKnowledgeChecks({ lessonIndex, errors, canAttach, questions, onChange, kinds, difficulties, readingSections = [] }: SharedProps & {
    readingSections?: {heading:string}[]; questions: KnowledgeCheckInput[]; onChange: (questions: KnowledgeCheckInput[]) => void; kinds: Choice[]; difficulties: Choice[];
}) {
    const prefix = `lessons.${lessonIndex}.knowledge_checks`;
    const supportedKinds = kinds.filter(option => ['question', 'scenario'].includes(option.value));
    const supportedDifficulties = difficulties.filter(option => ['Easy', 'Moderate', 'Hard'].includes(option.value));
    const update = (index: number, patch: Partial<KnowledgeCheckInput>) => onChange(questions.map((item, i) => i === index ? { ...item, ...patch } : item));
    return <div className="pm-course-admin-repeat-card">
        <div className="pm-course-admin-section-heading"><h3 className="pm-admin-subheading">Knowledge check (MCQ)</h3><p>Add multiple-choice questions with one correct answer and an explanation. New questions are saved to the lesson question bank.</p></div>
        {!canAttach && <p className="pm-admin-error">Select a curriculum section and topic to add questions.</p>}
        {questions.map((question, index) => {
            const key = `${prefix}.${index}`;
            return <div className="pm-course-admin-repeat-card" key={index}>
                <div className="pm-course-admin-repeat-card-head"><strong>New question {index + 1}</strong><button type="button" className="pm-course-admin-remove" onClick={() => onChange(questions.filter((_, i) => i !== index))}><Trash2 size={16}/> Remove</button></div>
                <div className="pm-course-admin-fields">
                    <AdminChoice id={`${key}-kind`} label="MCQ format" value={question.kind} options={supportedKinds} onChange={kind => update(index, { kind, ...(kind === 'question' ? { scenario_text: '', scenario_video_url: '' } : {}) })} error={errors[`${key}.kind`]} errorKey={`${key}.kind`}/>
                    <AdminChoice id={`${key}-difficulty`} label="Difficulty" value={question.difficulty} options={supportedDifficulties} onChange={difficulty => update(index, { difficulty })} error={errors[`${key}.difficulty`]} errorKey={`${key}.difficulty`}/>
                </div>
                {question.kind === 'scenario' && <><label className="pm-admin-field"><span>Scenario text (optional)</span><textarea aria-invalid={!!errors[`${key}.scenario_text`] || undefined} aria-describedby={errors[`${key}.scenario_text`] ? `${key}.scenario_text-error` : undefined} rows={3} maxLength={10000} value={question.scenario_text} onChange={e => update(index, { scenario_text: e.target.value })}/>{fieldError(errors, `${key}.scenario_text`)}</label><label className="pm-admin-field"><span>Scenario video URL (optional)</span><input aria-invalid={!!errors[`${key}.scenario_video_url`] || undefined} aria-describedby={errors[`${key}.scenario_video_url`] ? `${key}.scenario_video_url-error` : undefined} type="url" maxLength={2000} value={question.scenario_video_url} onChange={e => update(index, { scenario_video_url: e.target.value })}/>{fieldError(errors, `${key}.scenario_video_url`)}</label></>}
                <label className="pm-admin-field"><span>Question</span><textarea required aria-invalid={!!errors[`${key}.prompt`] || undefined} aria-describedby={errors[`${key}.prompt`] ? `${key}.prompt-error` : undefined} rows={2} maxLength={10000} value={question.prompt} onChange={e => update(index, { prompt: e.target.value })}/>{fieldError(errors, `${key}.prompt`)}</label>
                <div className="pm-course-admin-fields">{letters.map(letter => <label className="pm-admin-field" key={letter}><span>Option {letter}</span><input required aria-invalid={!!errors[`${key}.options.${letter}`] || undefined} aria-describedby={errors[`${key}.options.${letter}`] ? `${key}.options.${letter}-error` : undefined} maxLength={3000} value={question.options[letter]} onChange={e => update(index, { options: { ...question.options, [letter]: e.target.value } })}/>{fieldError(errors, `${key}.options.${letter}`)}</label>)}</div>
                {fieldError(errors, `${key}.options`)}
                <AdminChoice id={`${key}-answer`} label="Correct answer" required value={question.correct_option} options={letters.map(letter => ({ value: letter, label: `Option ${letter}` }))} onChange={correct_option => update(index, { correct_option: correct_option as Letter })} error={errors[`${key}.correct_option`]} errorKey={`${key}.correct_option`}/>
                <label className="pm-admin-field"><span>Correct answer explanation</span><textarea required aria-invalid={!!errors[`${key}.explanation`] || undefined} aria-describedby={errors[`${key}.explanation`] ? `${key}.explanation-error` : undefined} rows={3} maxLength={20000} value={question.explanation} onChange={e => update(index, { explanation: e.target.value })}/>{fieldError(errors, `${key}.explanation`)}</label>
                <label className="pm-admin-field"><span>Incorrect answer feedback (optional)</span><textarea rows={3} maxLength={20000} value={question.incorrect_feedback ?? ''} onChange={e=>update(index,{incorrect_feedback:e.target.value})}/>{fieldError(errors,`${key}.incorrect_feedback`)}</label>
                {readingSections.length>0 && <AdminChoice id={`${key}-revisit`} label="Revisit reading section (optional)" clearable value={String(question.revisit_section_order ?? '')} options={readingSections.map((section,i)=>({value:String(i+1),label:plainFormattedText(section.heading) || `Section ${i+1}`}))} onChange={next=>update(index,{revisit_section_order:next?Number(next):null})} error={errors[`${key}.revisit_section_order`]} errorKey={`${key}.revisit_section_order`}/>}
            </div>;
        })}
        {fieldError(errors, prefix)}
        <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={!canAttach || questions.length >= 50 || !supportedKinds.length || !supportedDifficulties.length} onClick={() => onChange([...questions, { kind: supportedKinds.find(item => item.value === 'question')?.value ?? supportedKinds[0].value, difficulty: supportedDifficulties.find(item => item.value === 'Moderate')?.value ?? supportedDifficulties[0].value, prompt: '', options: { A: '', B: '', C: '', D: '' }, correct_option: '', explanation: '', scenario_text: '', scenario_video_url: '' }])}><Plus size={16}/> Add MCQ</button>
    </div>;
}

export function LessonReferenceLinks({ lessonIndex, errors, canAttach, allowLinks, links, onChange }: SharedProps & { allowLinks: boolean; links: ReferenceLinkInput[]; onChange: (links: ReferenceLinkInput[]) => void }) {
    const prefix = `lessons.${lessonIndex}.reference_links`;
    const update = (index: number, patch: Partial<ReferenceLinkInput>) => onChange(links.map((item, i) => i === index ? { ...item, ...patch } : item));
    return <div className="pm-course-admin-repeat-card">
        <div className="pm-course-admin-section-heading"><h3 className="pm-admin-subheading">Reference links</h3><p>Add clickable HTTPS references. After saving the course, upload documents from the lesson’s Resources manager in Edit course.</p></div>
        {!allowLinks && <p className="pm-admin-error">Reference links are disabled in course master data.</p>}
        {links.map((link, index) => <div className="pm-course-admin-repeat-card" key={index}>
            <div className="pm-course-admin-repeat-card-head"><strong>Reference {index + 1}</strong><button type="button" className="pm-course-admin-remove" onClick={() => onChange(links.filter((_, i) => i !== index))}><Trash2 size={16}/> Remove</button></div>
            <label className="pm-admin-field"><span>Title</span><input required aria-invalid={!!errors[`${prefix}.${index}.title`] || undefined} aria-describedby={errors[`${prefix}.${index}.title`] ? `${prefix}.${index}.title-error` : undefined} maxLength={200} value={link.title} onChange={e => update(index, { title: e.target.value })}/>{fieldError(errors, `${prefix}.${index}.title`)}</label>
            <label className="pm-admin-field"><span>HTTPS URL</span><input required aria-invalid={!!errors[`${prefix}.${index}.url`] || undefined} aria-describedby={errors[`${prefix}.${index}.url`] ? `${prefix}.${index}.url-error` : undefined} type="url" maxLength={2000} value={link.url} onChange={e => update(index, { url: e.target.value })}/>{fieldError(errors, `${prefix}.${index}.url`)}</label>
            <label className="pm-admin-field"><span>Description (optional)</span><textarea aria-invalid={!!errors[`${prefix}.${index}.description`] || undefined} aria-describedby={errors[`${prefix}.${index}.description`] ? `${prefix}.${index}.description-error` : undefined} rows={2} maxLength={2000} value={link.description} onChange={e => update(index, { description: e.target.value })}/>{fieldError(errors, `${prefix}.${index}.description`)}</label>
        </div>)}
        {fieldError(errors, prefix)}
        <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={!canAttach || !allowLinks || links.length >= 30} onClick={() => onChange([...links, { title: '', url: '', description: '' }])}><Plus size={16}/> Add reference link</button>
    </div>;
}
