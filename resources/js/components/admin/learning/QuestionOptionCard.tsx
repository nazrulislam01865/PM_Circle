import { RichField } from '@/components/admin/learning/RichField';
import type { ReactNode } from 'react';

/** The same answer/feedback layout for course and simulator question editors. */
export function QuestionOptionCard({ label, name, correct, multiple = false, answer, onAnswer, explanation, onExplanation, onSelect, answerError, explanationError, explanationRequired = true }: {
    label: string; name: string; correct: boolean; multiple?: boolean;
    answer?: string; onAnswer?: (text: string) => void;
    explanation: string; onExplanation: (text: string) => void; onSelect: () => void;
    answerError?: ReactNode; explanationError?: ReactNode; explanationRequired?: boolean;
}) {
    return <div className={`pm-question-option-card${correct ? ' is-correct' : ''}`}>
        <label className="pm-course-admin-publish pm-question-option-selector">
            <input type={multiple ? 'checkbox' : 'radio'} name={name} checked={correct} onChange={onSelect}/>
            <span className="pm-question-option-label"><strong>{label}</strong>{correct && <strong className="pm-question-correct-label">Correct answer</strong>}</span>
        </label>
        {onAnswer && <label className="pm-admin-field"><span>Answer text</span><textarea required rows={2} maxLength={10000} value={answer ?? ''} onChange={e => onAnswer(e.target.value)}/>{answerError}</label>}
        <RichField label={<>{correct ? 'Why this answer is correct' : 'Why this answer is incorrect'}</>} required={explanationRequired} rows={2} maxLength={10000} value={explanation} onChange={e => onExplanation(e.target.value)}>{explanationError}</RichField>
    </div>;
}
