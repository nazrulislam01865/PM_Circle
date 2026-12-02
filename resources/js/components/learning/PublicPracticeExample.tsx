import { useId, useState } from 'react';
import type { PublicPracticeExample as Example } from '@/types/learning';
import { QuestionAnswerInput } from './QuestionAnswerInput';
import { QuestionScenario } from './QuestionScenario';
import { isChoiceQuestion, selectedLetters, answerLabel } from './questionAnswerTypes';
import { LessonFormattedText } from './LessonFormattedText';

/** Public examples are self-review only; do not write attempts or expose bank answers. */
export function PublicPracticeExample({example}:{example:Example}) {
    const id=useId();const [answer,setAnswer]=useState('');const [checked,setChecked]=useState(false);
    const type=example.question_type??'open_ended';const options=example.options??{};
    const key=example.correct_option??example.answer??'';
    if(!example.question_type)return <LessonFormattedText text={example.answer??''}/>;
    return <div className="pm-public-practice-example">
        <QuestionScenario text={example.scenario_text} videoUrl={example.scenario_video_url}/>
        <QuestionAnswerInput id={id} type={type} options={options} value={answer} onChange={next=>{setAnswer(next);setChecked(false);}} practice/>
        <div className="pm-course-workspace-actions"><button className="pm-guide-button" type="button" disabled={!answer.trim()} onClick={()=>setChecked(true)}>Review answer</button>{checked&&<button className="pm-guide-button is-outline" type="button" onClick={()=>{setAnswer('');setChecked(false);}}>Try again</button>}</div>
        {checked&&<div className="pm-public-practice-feedback" role="status"><strong>{type==='open_ended'?'Sample answer':'Correct answer'}</strong><p>{answerLabel(type,options,key)}</p>
            {isChoiceQuestion(type)&&Object.entries(options).map(([letter,text])=><div key={letter} className={`pm-public-practice-option${selectedLetters(key).includes(letter)?' is-correct':''}`}><strong>{letter}. {text} — {selectedLetters(key).includes(letter)?'Correct':'Incorrect'}</strong>{example.option_explanations?.[letter]&&<LessonFormattedText text={example.option_explanations[letter]}/>}</div>)}
            {!isChoiceQuestion(type)&&example.explanation&&<LessonFormattedText text={example.explanation}/>}
            {!isChoiceQuestion(type)&&type!=='open_ended'&&example.incorrect_feedback&&<><strong>If your answer differs</strong><LessonFormattedText text={example.incorrect_feedback}/></>}</div>}
    </div>;
}
