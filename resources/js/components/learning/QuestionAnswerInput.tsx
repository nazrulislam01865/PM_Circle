import { isChoiceQuestion, selectedLetters, toggleLetter } from './questionAnswerTypes';

/** Shared learner controls; answer keys are never provided to this component. */
export function QuestionAnswerInput({id,type,options,value,onChange,practice=false}:{id:number|string;type?:string;options:Record<string,string>;value:string;onChange:(value:string)=>void;practice?:boolean}) {
    if (!isChoiceQuestion(type)) return <label className={practice?"pm-course-quiz-answer-field":"pm-guide-field-label"}><span>{type==='numeric'?'Your numeric answer': 'Your answer'}</span>{type==='open_ended'?<textarea className={practice?"pm-course-quiz-answer-control":"pm-guide-control"} rows={4} maxLength={10000} value={value} onChange={e=>onChange(e.target.value)}/>:<input className={practice?"pm-course-quiz-answer-control":"pm-guide-control"} inputMode={type==='numeric'?'decimal':'text'} maxLength={type==='numeric'?100:10000} value={value} onChange={e=>onChange(e.target.value)}/>}</label>;
    return <div className={practice?'pm-course-quiz-options':'pm-course-lesson-options'}>{Object.entries(options).map(([key,text])=>{
        const checked=type==='multiple_choice'?selectedLetters(value).includes(key):value===key;
        return <label key={key} className={practice?`pm-course-quiz-option${checked?' is-selected':''}`:undefined}><input type={type==='multiple_choice'?'checkbox':'radio'} name={`question-${id}`} checked={checked} onChange={()=>onChange(type==='multiple_choice'?toggleLetter(value,key):key)}/>{practice&&<strong>{key}.</strong>}<span>{text}</span></label>;
    })}</div>;
}
