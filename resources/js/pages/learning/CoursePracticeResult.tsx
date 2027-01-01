import { Formatted } from '@/components/learning/Formatted';
import { applicationUrl } from '@/lib/application-url';
import { answerLabel, isChoiceQuestion, selectedLetters } from '@/components/learning/questionAnswerTypes';
import { OptionExplanations, needsGeneralExplanation } from '@/components/learning/OptionExplanations';
import { QuestionScenario } from '@/components/learning/QuestionScenario';
import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import { PublicLayout } from '@/layouts/pm/PublicLayout';

type Question = { id: number; kind: string; questionType?:string; verdict?:boolean|null; incorrectFeedback?:string|null; optionExplanations?:Record<string,string>|null; section: string; topic: string; prompt: string; scenarioText?: string | null; scenarioVideoUrl?: string | null; options: Record<string, string>; correct: string; explanation: string | null };
type Props = { course: { title: string; slug: string }; attempt: { id: number; status: string; score: number; total: number; answers: Record<string, string>; questions: Question[] } };

export default function CoursePracticeResult({ course, attempt }: Props) {
    const expired = attempt.status === 'expired';
    const percentage = attempt.total ? Math.round(attempt.score / attempt.total * 100) : 0;
    return <PublicLayout siteLayout={false} active="/learning">
        <Head title={`Practice result | ${course.title}`}/>
        <div className="pm-container pm-course-quiz pm-course-quiz-results">
            <Link href={applicationUrl(`/learning/courses/${encodeURIComponent(course.slug)}`)} className="pm-course-quiz-back"><ArrowLeft size={17}/> Back to course</Link>
            <section className="pm-system-card pm-course-quiz-result-hero"><div><span>{expired ? 'Time ended' : 'Practice completed'}</span><h1>{course.title}</h1><p>{attempt.total?`${attempt.score} of ${attempt.total} scored answers correct`:'No automatically scored questions'}{expired ? ' from answers saved before time ended' : ''}</p></div><strong>{attempt.total?`${percentage}%`:'Self-review'}</strong></section>
            <section className="pm-course-quiz-review"><h2>Question review</h2>{attempt.questions.map((question, index) => {
                const selected = attempt.answers[String(question.id)] ?? null;
                const correct = question.verdict===undefined?selected===question.correct:question.verdict;
                const correctKeys=selectedLetters(question.correct), selectedKeys=selectedLetters(selected??'');
                return <article key={question.id} className="pm-system-card pm-course-quiz-review-card"><div className="pm-course-quiz-question-meta"><strong>Question {index + 1}</strong><span>{question.section} · {question.topic}</span></div><QuestionScenario key={question.id} text={question.scenarioText} videoUrl={question.scenarioVideoUrl}/><h3><Formatted text={question.prompt}/></h3><p className={`pm-course-quiz-verdict ${correct ? 'is-correct' : ''}`}>{correct===null?null:correct ? <CheckCircle2 size={18}/> : <XCircle size={18}/>} {correct===null?'Self-review (not scored)':correct ? 'Correct' : selected ? 'Incorrect' : 'Not answered'}</p><div className="pm-course-quiz-review-options">{isChoiceQuestion(question.questionType)?Object.entries(question.options).map(([key, option]) => <div key={key} className={`${correctKeys.includes(key) ? 'is-correct' : ''} ${selectedKeys.includes(key) && !correctKeys.includes(key) ? 'is-wrong' : ''}`}><strong>{key}.</strong> {option}{correctKeys.includes(key) && <span> Correct answer</span>}{selectedKeys.includes(key) && !correctKeys.includes(key) && <span> Your choice</span>}</div>):<div><p><strong>Your answer:</strong> {selected??'Not answered'}</p><p><strong>{correct===null?'Sample answer:':'Accepted answer:'}</strong> {answerLabel(question.questionType,question.options,question.correct)}</p></div>}</div>{correct===false&&!question.optionExplanations&&question.incorrectFeedback&&<div className="pm-course-quiz-explanation"><strong>Incorrect answer feedback</strong><p>{question.incorrectFeedback}</p></div>}<OptionExplanations options={question.options} correct={question.correct} explanations={question.optionExplanations}/>{needsGeneralExplanation(question.correct,question.optionExplanations)&&question.explanation && <div className="pm-course-quiz-explanation"><strong>Explanation</strong><div><Formatted text={question.explanation}/></div></div>}</article>;
            })}</section>
        </div>
    </PublicLayout>;
}
