import { Link } from '@inertiajs/react';
import { Check, ChevronRight, CircleHelp, Flag, Layers, Lightbulb, X } from 'lucide-react';
import { useState, type ReactNode, type CSSProperties } from 'react';
import { MemberDashboardLayout } from '@/layouts/pm/MemberDashboardLayout';
import type { DashboardShellData } from '@/types/dashboard';

export type ExamQuestion = {
    id: number; domain: string; difficulty: string; prompt: string;
    options: Record<string, string>;
    code?: string; correct?: string; explanation?: string; otherOptions?: string | null;
    approach?: string | null; industry?: string | null;
    takeaway?: string | null; concepts?: string | null; references?: string | null;
};
export type ExamResponse = { choice: string | null; marked: boolean };
export type ExamResponses = Record<string, ExamResponse>;
export type ExamAttempt = { id: number; total: number; expiresAt?: string; correct?: number; finishedAt?: string };

export const examBase = '/exams/pmp';
export const examResult = (id: number) => `${examBase}/attempts/${id}/result`;
export const examReview = (id: number) => `${examBase}/attempts/${id}/review`;

export function ExamPage({ shell, children, className = '' }: { shell: DashboardShellData; children: ReactNode; className?: string }) {
    return <MemberDashboardLayout dashboard={shell}><div className={`pm-exam pm-exam-page${className ? ` ${className}` : ''}`}>{children}</div></MemberDashboardLayout>;
}

type ExamBreadcrumbPart = string | { label: string; href?: string };
export function ExamBreadcrumb({ parts = [] }: { parts?: ExamBreadcrumbPart[] }) {
    const trail = [
        { label: 'Home', href: '/dashboard' },
        { label: 'Learn & Practice', href: '/dashboard/learning' },
        { label: 'PMP® Exam Simulator', href: parts.length ? examBase : null },
        ...parts.map(part => typeof part === 'string' ? { label: part, href: null } : { label: part.label, href: part.href ?? null }),
    ];
    return <nav className="pm-course-detail-breadcrumb pm-exam-breadcrumb" aria-label="Breadcrumb">
        {trail.map((item, index) => <span key={`${item.label}-${index}`} className="pm-exam-crumb">
            {index > 0 && <ChevronRight aria-hidden="true" size={15}/>}
            {item.href ? <Link href={item.href}>{item.label}</Link> : <span aria-current={index === trail.length - 1 ? 'page' : undefined}>{item.label}</span>}
        </span>)}
    </nav>;
}

export function ExamStatus({ total, correct, answered }: { total: number; correct: number; answered: number }) {
    const wrong = Math.max(0, answered - correct);
    const missed = Math.max(0, total - answered);
    const percent = (count: number) => total ? Number((count / total * 100).toFixed(1)) : 0;
    const correctPercent = percent(correct);
    const wrongPercent = percent(wrong);
    const missedPercent = percent(missed);
    return <section className="pm-exam-panel pm-exam-summary" aria-label="Review summary">
        <h2>Review Summary</h2>
        <div className="pm-exam-summary-content">
            <div className="pm-exam-donut" role="img"
                aria-label={`${total} questions: ${correct} correct, ${wrong} incorrect, ${missed} unanswered`}
                style={{ '--exam-score': `${total ? correct / total * 100 : 0}%`, '--exam-answered': `${total ? answered / total * 100 : 0}%` } as CSSProperties}>
                <span aria-hidden="true"><strong>{total}</strong><span className="pm-exam-donut-label">Questions</span></span>
            </div>
            <div className="pm-exam-summary-items" aria-label="Answer breakdown">
                <div className="pm-exam-summary-row"><span><i className="good"/>Correct</span><span>{correct}</span><strong>{correctPercent}%</strong></div>
                <div className="pm-exam-summary-row"><span><i className="bad"/>Incorrect</span><span>{wrong}</span><strong>{wrongPercent}%</strong></div>
                <div className="pm-exam-summary-row"><span><i className="empty"/>Unanswered</span><span>{missed}</span><strong>{missedPercent}%</strong></div>
            </div>
        </div>
    </section>;
}

export function ExamExplanation({ question }: { question: ExamQuestion }) {
    const tabs = ['Explanation', 'Key Takeaway', 'Related Concepts', 'References'] as const;
    const icons = [<Check key="a" aria-hidden="true"/>, <Lightbulb key="b" aria-hidden="true"/>, <Layers key="c" aria-hidden="true"/>, <CircleHelp key="d" aria-hidden="true"/>];
    const [tab, setTab] = useState<(typeof tabs)[number]>('Explanation');
    return <section className="pm-exam-explanation">
        <div className="pm-exam-explanation-tabs pm-workspace-tabs" role="tablist" aria-label="Question explanation">
            {tabs.map((label, index) => <button className="pm-workspace-tab" role="tab" type="button" key={label} aria-selected={tab === label} onClick={() => setTab(label)}>{icons[index]}<span>{label}</span></button>)}
        </div>
        <div className="pm-exam-explanation-body" role="tabpanel">
            {tab === 'Explanation' && <><div className="pm-exam-correct-note"><Check size={20}/><div><strong>Correct Answer: {question.correct}</strong><p>{question.explanation}</p></div></div>
                {question.otherOptions && <div className="pm-exam-info-note"><CircleHelp size={20}/><div><strong>Why the Other Options Are Not Correct</strong><p>{question.otherOptions}</p></div></div>}</>}
            {tab === 'Key Takeaway' && <p>{question.takeaway ?? 'Review the rationale for the correct option.'}</p>}
            {tab === 'Related Concepts' && <p>{question.concepts ?? 'Project management knowledge areas'}</p>}
            {tab === 'References' && <p>{question.references ?? 'PMWaypoint study resources'}</p>}
        </div>
    </section>;
}

export function ExamOptionList({ question, chosen, struck = [], onChoose, onStrike, readonly = false, reveal = false, strikeMode = false }: {
    question: ExamQuestion; chosen?: string | null; struck?: string[];
    onChoose?: (key: string) => void; onStrike?: (key: string) => void;
    readonly?: boolean; reveal?: boolean; strikeMode?: boolean;
}) {
    return <div className="pm-exam-options" role="group" aria-label="Answer choices">
        {Object.entries(question.options).map(([key, content]) => {
            const isCorrect = reveal && key === question.correct;
            const isWrong = reveal && key === chosen && !isCorrect;
            const eliminated = struck.includes(key);
            return <div key={key} className={`pm-exam-choice ${key === chosen ? 'is-selected' : ''} ${struck.includes(key) ? 'is-struck' : ''} ${isCorrect ? 'is-correct' : ''} ${isWrong ? 'is-incorrect' : ''}`}>
                <label className="pm-exam-choice-label" title={eliminated ? 'Enable Strike Through and click again to restore this option' : undefined}
                    onClick={event => { if (strikeMode && onStrike) { event.preventDefault(); onStrike(key); } }}><input type="radio" name={`exam-${question.id}`} value={key}
                    checked={chosen === key} disabled={readonly || (eliminated && !strikeMode)} onChange={() => { if (!strikeMode && !eliminated) onChoose?.(key); }}/>
                    <strong>{key}.</strong><span className="pm-exam-choice-text">{content}</span></label>
                {eliminated && !readonly && onStrike && <button type="button" className="pm-exam-choice-strike" aria-label={`Cancel strike-through for option ${key}`} onClick={() => onStrike(key)}>Undo</button>}
                {isCorrect && <span className="pm-exam-choice-result">Correct Answer <Check size={14}/></span>}
                {isWrong && <span className="pm-exam-choice-result">Your Answer <X size={14}/></span>}
            </div>;
        })}
    </div>;
}

export function Highlighted({ content, active, onRemove }: { content: string; active: string[]; onRemove?: (term: string) => void }) {
    // Use React text nodes, never inject selected HTML into the question.
    const matches = active.filter(term => term.length > 0 && content.includes(term)).sort((a, b) => b.length - a.length);
    if (!matches.length) return <>{content}</>;
    const parts: ReactNode[] = [];
    let pos = 0;
    while (pos < content.length) {
        const candidate = matches.find(term => content.startsWith(term, pos));
        if (candidate) {
            const value = candidate;
            parts.push(<mark key={pos} className="pm-exam-highlight" title="Click to remove highlight" onClick={(event) => { event.preventDefault(); event.stopPropagation(); onRemove?.(value); }}>{value}</mark>);
            pos += value.length;
        } else {
            const start = pos;
            while (pos < content.length && !matches.some(term => content.startsWith(term, pos))) pos++;
            parts.push(content.slice(start, pos));
        }
    }
    return <>{parts}</>;
}

export function ReviewFlag({ marked }: { marked?: boolean }) { return marked && <span className="pm-exam-review-flag"><Flag size={18}/>Marked for Review</span>; }
