import { Formatted } from '@/components/learning/Formatted';
import { selectedLetters } from './questionAnswerTypes';

export function needsGeneralExplanation(correct:string, explanations?:Record<string,string>|null) {
    return !explanations || !selectedLetters(correct).every(key=>Boolean(explanations[key]?.trim()));
}

/** Only render authored explanations, after answer submission. */
export function OptionExplanations({ options, correct, explanations }: { options: Record<string,string>; correct:string; explanations?:Record<string,string>|null }) {
    const keys=selectedLetters(correct);
    const rows=Object.entries(options).filter(([key])=>Boolean(explanations?.[key]?.trim()));
    if (!rows.length) return null;
    return <div className="pm-course-quiz-explanation"><strong>Answer option explanations</strong>{rows.map(([key,option])=><div key={key}><strong>{key}. {option} — {keys.includes(key)?'Correct':'Incorrect'}:</strong> <Formatted text={explanations?.[key]}/></div>)}</div>;
}
