import { Formatted } from '@/components/learning/Formatted';
import { applicationUrl } from '@/lib/application-url';
import { QuestionScenario } from '@/components/learning/QuestionScenario';
import { QuestionAnswerInput } from '@/components/learning/QuestionAnswerInput';
import { isChoiceQuestion, questionTypeLabel } from '@/components/learning/questionAnswerTypes';
import { Head, Link, router } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, Clock3, Flag, Send } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { PublicLayout } from '@/layouts/pm/PublicLayout';

type Question = { id: number; kind: string; questionType?:string; section: string; topic: string; prompt: string; scenarioText?: string | null; scenarioVideoUrl?: string | null; options: Record<string, string> };
type Props = { course: { title: string; slug: string }; attempt: { id: number; expiresAt: string; serverNow: string; answers: Record<string, string>; questions: Question[] } };
const timeLabel = (remaining: number) => `${String(Math.floor(remaining / 3600)).padStart(2, '0')}:${String(Math.floor((remaining % 3600) / 60)).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;

export default function CoursePractice({ course, attempt }: Props) {
    const [index, setIndex] = useState(0);
    const [answers, setAnswers] = useState(attempt.answers);
    const [drafts,setDrafts]=useState<Record<string,string>>({});
    const [flagged, setFlagged] = useState<number[]>([]);
    const [saving, setSaving] = useState(false);
    const [savingError, setSavingError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [confirmSubmit, setConfirmSubmit] = useState(false);
    const serverOffset = useMemo(() => Date.parse(attempt.serverNow) - Date.now(), [attempt.serverNow]);
    const remainingNow = () => Math.max(0, Math.ceil((Date.parse(attempt.expiresAt) - Date.now() - serverOffset) / 1000));
    const [seconds, setSeconds] = useState(remainingNow);
    const pending = useRef<Promise<boolean> | null>(null);
    const submitted = useRef(false);
    const base = `/learning/courses/${encodeURIComponent(course.slug)}/practice/${attempt.id}`;
    const question = attempt.questions[index];
    const answered = Object.keys(answers).length;
    const hasUnsaved=Object.entries(drafts).some(([key,value])=>value!==(answers[key]??''));
    const sendSubmit = async () => {
        if (submitted.current) return;
        submitted.current = true;
        setSubmitting(true);
        if (pending.current) await pending.current;
        router.post(applicationUrl(`${base}/submit`), {}, { onError: () => { submitted.current = false; setSavingError('Could not submit the practice. Please retry.'); }, onFinish: () => setSubmitting(false) });
    };
    const submitRef = useRef(sendSubmit);
    submitRef.current = sendSubmit;
    useEffect(() => {
        const timer = window.setInterval(() => {
            const left = Math.max(0, Math.ceil((Date.parse(attempt.expiresAt) - Date.now() - serverOffset) / 1000));
            setSeconds(left);
            if (left <= 0) { window.clearInterval(timer); void submitRef.current(); }
        }, 1000);
        return () => window.clearInterval(timer);
    }, [attempt.expiresAt, serverOffset]);
    const choose = async (value: string) => {
        if (saving || submitting || seconds <= 0) return;
        const key = String(question.id);
        const old = answers[key];
        setAnswers(previous => {const next={...previous};if(value.trim())next[key]=value;else delete next[key];return next;});
        setSavingError(''); setSaving(true);
        const promise = (async () => {
            try {
                const csrf = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? '';
                const response = await fetch(applicationUrl(`${base}/answer`), {
                    method: 'PUT', credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': csrf },
                    body: JSON.stringify({ question_id: question.id, option: value }),
                });
                if (!response.ok) { const payload = await response.json().catch(()=>null); throw Error(response.status === 422 && typeof payload?.message === 'string' ? payload.message : 'Could not save your answer.'); }
                return true;
            } catch (error) {
                setAnswers(previous => { const next = { ...previous }; if (old) next[key] = old; else delete next[key]; return next; });
                setSavingError(error instanceof Error ? error.message : 'Answer was not saved. Please try again.');
                return false;
            } finally { setSaving(false); }
        })();
        pending.current = promise;
        await promise;
        if (pending.current === promise) pending.current = null;
    };
    return <PublicLayout siteLayout={false} active="/learning">
        <Head title={`Practice | ${course.title}`}/>
        <div className="pm-container pm-course-quiz">
            <div className="pm-course-quiz-head"><Link href={applicationUrl(`/learning/courses/${encodeURIComponent(course.slug)}`)}><ArrowLeft size={17}/> Course details</Link><div><h1>{course.title}</h1><p>Curriculum practice exam</p></div><div className="pm-course-quiz-timer" aria-live="off"><Clock3 size={19}/><strong>{timeLabel(seconds)}</strong></div></div>
            <div className="pm-course-quiz-progress" role="progressbar" aria-label="Answered questions" aria-valuenow={answered} aria-valuemin={0} aria-valuemax={attempt.questions.length}><span style={{ width: `${answered / attempt.questions.length * 100}%` }}/></div>
            <div className="pm-course-quiz-layout"><section className="pm-system-card pm-course-quiz-question">
                <div className="pm-course-quiz-question-meta"><strong>Question {index + 1} of {attempt.questions.length}</strong><span>{questionTypeLabel(question.questionType)}</span><span>{question.section} · {question.topic}</span></div>
                <QuestionScenario key={question.id} text={question.scenarioText} videoUrl={question.scenarioVideoUrl}/><h2><Formatted text={question.prompt}/></h2>
                <fieldset disabled={saving || submitting || seconds <= 0}><legend className="pm-course-quiz-sr">Your answer</legend><QuestionAnswerInput id={question.id} type={question.questionType} options={question.options} value={isChoiceQuestion(question.questionType)?answers[String(question.id)]??'':drafts[String(question.id)]??answers[String(question.id)]??''} practice onChange={value=>{if(isChoiceQuestion(question.questionType))void choose(value);else setDrafts(old=>({...old,[String(question.id)]:value}));}}/>{!isChoiceQuestion(question.questionType)&&<button type="button" className="pm-system-button" disabled={saving||submitting||(drafts[String(question.id)]??answers[String(question.id)]??'')===(answers[String(question.id)]??'')} onClick={()=>void choose(drafts[String(question.id)]??'')}>Save answer</button>}</fieldset>
                {hasUnsaved&&<p className="pm-course-quiz-error" role="status">Save your typed answer before finishing.</p>}{savingError && <p className="pm-course-quiz-error" role="alert">{savingError}</p>}
                <div className="pm-course-quiz-actions"><button type="button" className="pm-course-quiz-quiet" aria-pressed={flagged.includes(question.id)} onClick={() => setFlagged(old => old.includes(question.id) ? old.filter(id => id !== question.id) : [...old, question.id])}><Flag size={17}/>{flagged.includes(question.id) ? 'Unmark' : 'Mark for review'}</button><div><button type="button" className="pm-course-quiz-quiet" disabled={index === 0||hasUnsaved||saving} onClick={() => setIndex(old => old - 1)}><ArrowLeft size={17}/> Previous</button><button type="button" className="pm-system-button" disabled={index >= attempt.questions.length - 1||hasUnsaved||saving} onClick={() => setIndex(old => old + 1)}>Next <ArrowRight size={17}/></button></div></div>
            </section><aside className="pm-system-card pm-course-quiz-navigator"><h2>Question navigator</h2><p>{answered} answered · {attempt.questions.length - answered} remaining · {flagged.length} marked</p><div className="pm-course-quiz-numbers">{attempt.questions.map((item, position) => <button key={item.id} type="button" aria-label={`Question ${position + 1}`} aria-current={position === index ? 'step' : undefined} className={`${position === index ? 'is-current ' : ''}${answers[String(item.id)] ? 'is-answered ' : ''}${flagged.includes(item.id) ? 'is-marked' : ''}`} disabled={hasUnsaved||saving} onClick={() => setIndex(position)}>{position + 1}</button>)}</div><button className="pm-system-button pm-course-quiz-finish" type="button" disabled={hasUnsaved||saving} onClick={() => setConfirmSubmit(true)}><Send size={17}/> Finish & review</button></aside></div>
            <Dialog open={confirmSubmit} onOpenChange={open => { if (!open && !submitting) setConfirmSubmit(false); }}><DialogContent className="pm-course-quiz-dialog pm-system-card" showCloseButton={false} onPointerDownOutside={event => event.preventDefault()}><DialogTitle>Finish practice?</DialogTitle><DialogDescription>{answered} of {attempt.questions.length} questions answered. Unanswered objective questions count as incorrect. Open-ended answers are for self-review. Your answers cannot be changed after submission.</DialogDescription><div><button type="button" className="pm-course-quiz-quiet" onClick={() => setConfirmSubmit(false)}>Continue practice</button><button type="button" className="pm-system-button" disabled={submitting} onClick={() => { void sendSubmit(); }}>{submitting ? 'Submitting…' : 'Submit practice'}</button></div></DialogContent></Dialog>
        </div>
    </PublicLayout>;
}
