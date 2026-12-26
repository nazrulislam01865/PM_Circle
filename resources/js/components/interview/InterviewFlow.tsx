import { applicationUrl } from '@/lib/application-url';
import { Link } from '@inertiajs/react';
import '../../../css/pm-career-prototype.css';
import { Check, ChevronDown, Lightbulb } from 'lucide-react';
import type { ReactNode } from 'react';
import { InterviewCard, InterviewPage, InterviewProgress } from './InterviewShared';
import { interviewBase, scoreLabel, type Evaluation, type InterviewHistory, type InterviewQuestion, type InterviewShell } from './types';

export const professionFor = (role: string) => /scrum|agile coach/i.test(role) ? 'Scrum Master' : /business analys/i.test(role) ? 'Business Analysis' : /product (manager|owner|management)/i.test(role) ? 'Product Management' : /project|program|programme/i.test(role) ? 'Project Management' : 'Other';
export const questionTopic = (question: InterviewQuestion) => question.topic || question.text;
export function Difficulty({ question }: { question: InterviewQuestion }) {
    const difficulty = question.difficulty || (question.type === 'Situational' || question.type === 'Technical' ? 'Medium' : 'Easy');
    return <span className={`pm-if-tag is-${difficulty.toLowerCase()}`}>{difficulty}</span>;
}
export function FlowPage({ shell, children, rail, hero = false, heroCopy }: { shell: InterviewShell; children: ReactNode; rail?: ReactNode; hero?: boolean; heroCopy?: { title: string; description: string } }) {
    return <InterviewPage shell={shell} className="pm-interview-flow pmw-prototype pm-career-surface"><header className="career-hero"><div><span className="career-tag">Career tools</span><h1>AI Interview Prep</h1><p>Know what to practice, rehearse your answers, and try again with specific feedback.</p></div><Link href={applicationUrl('/membership?view=usage')}>View AI usage</Link></header>
        <div className="career-usage"><div><strong>{hero && heroCopy?.title || 'Interview practice'}</strong><p>{hero && heroCopy?.description || 'Your saved sessions and feedback are private to your account.'}</p></div><Link href={applicationUrl(`${interviewBase}/results`)}>Interview results</Link></div>
        <div className={`pm-if-layout ${rail ? '' : 'is-single'}`}><div className="pm-if-stack">{children}</div>{rail && <aside className="pm-if-stack">{rail}</aside>}</div></InterviewPage>;
}
export function Wizard({ step, children, left, right }: { step?: number; children: ReactNode; left?: ReactNode; right?: ReactNode }) {
    return <section className="pm-interview-card pm-if-wizard">{step !== undefined && <ol className="pm-if-steps" aria-label="Interview preparation steps">{['Add the job', 'Prep plan', 'Interview', 'Feedback'].map((label, index) => <li key={label} className={index === step ? 'is-current' : index < step ? 'is-done' : ''} aria-current={index === step ? 'step' : undefined}><span>{index < step ? <Check size={14}/> : index + 1}</span>{label}</li>)}</ol>}<div className="pm-if-pad">{children}</div><div className="pm-if-toolbar"><div>{left}</div><div>{right}</div></div></section>;
}
export function Intro({ title, description }: { title: string; description: string }) { return <div className="pm-if-intro"><h2>{title}</h2><p>{description}</p></div>; }
export function Brief({ rows, previous, coaching, resume }: { rows: [string, ReactNode][]; previous?: InterviewHistory; coaching?: boolean; resume?: ReactNode }) {
    return <><InterviewCard title="Practice brief"><dl className="pm-if-summary">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></InterviewCard><InterviewCard title={coaching ? 'Answer coaching' : 'Previous practice'}>{coaching ? <p className="pm-if-muted">Use a real example. Explain your role, the actions you took, and what changed. For hypothetical questions, explain your first steps and why.</p> : previous ? <div className="pm-if-stack-small"><strong>{previous.role}</strong><p className="pm-if-note">{scoreLabel(previous.overall_score)}/10 · {previous.answered_count === undefined ? `${previous.question_count} questions` : `${previous.answered_count}/${previous.question_count} answered`}</p><Link className="pm-button pm-button-outline pm-if-self" href={applicationUrl(`${interviewBase}/results`)}>View history</Link></div> : <p className="pm-if-muted">Completed sessions and answer feedback will appear here.</p>}</InterviewCard>{resume}</>;
}
export function Feedback({ evaluation }: { evaluation: Evaluation }) {
    const criteria = [['relevance', 'Relevance'], ['accuracy', 'Accuracy'], ['reasoning', 'Reasoning'], ['communication', 'Communication']] as const;
    return <section className="pm-if-box pm-if-feedback" aria-label="AI answer evaluation">
        <div className="pm-if-feedback-header">
            <div><h3>AI answer feedback</h3><p className="pm-if-note">Overall score</p></div>
            <strong className="pm-if-score">{scoreLabel(evaluation.score)}<small>/10</small></strong>
        </div>
        <p className="pm-if-feedback-summary" translate="no">{evaluation.summary}</p>
        <div className="pm-if-feedback-metrics">{criteria.map(([key, label]) => <div key={key} className="pm-if-feedback-metric"><div className="pm-if-between"><strong>{label}</strong><span>{evaluation.criteria[key].points}/10</span></div><InterviewProgress value={evaluation.criteria[key].points}/></div>)}</div>
        {evaluation.strengths.length > 0 && <div className="pm-if-feedback-section"><h4>Strengths</h4><ul>{evaluation.strengths.map((item, i) => <li key={i} translate="no">{item}</li>)}</ul></div>}
        <div className="pm-if-feedback-section"><h4><Lightbulb size={18} aria-hidden="true"/> Suggestions for improvement</h4><ul>{evaluation.improvements.map((item, i) => <li key={i} translate="no">{item}</li>)}</ul></div>
        <details className="pm-if-feedback-detail"><summary>Score breakdown <ChevronDown size={16} aria-hidden="true"/></summary><div>{criteria.map(([key, label]) => <div key={key} className="pm-if-item"><div className="pm-if-between"><strong>{label}</strong><strong>{evaluation.criteria[key].points}/10</strong></div><p translate="no">{evaluation.criteria[key].evidence}</p></div>)}</div></details>
        <details className="pm-if-feedback-detail"><summary>Suggested answer outline <ChevronDown size={16} aria-hidden="true"/></summary><p className="pm-if-answer-text" translate="no">{evaluation.suggested_answer}</p></details>
        <p className="pm-if-note">AI scores are educational feedback, not a hiring decision.</p>
    </section>;
}
