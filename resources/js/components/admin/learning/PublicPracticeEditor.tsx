import { Plus, Trash2 } from 'lucide-react';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { QuestionAnswerFields, newQuestionAnswers } from './QuestionAnswerFields';
import { isChoiceQuestion, type QuestionType } from '@/components/learning/questionAnswerTypes';
import type { PublicPracticeExample } from '@/types/learning';
import type { ReactNode } from 'react';

type Choice = {value:string;label:string};
const newExample=(type: QuestionType):PublicPracticeExample=>({question:'',kind:'question',difficulty:'Moderate',...newQuestionAnswers(type),explanation:''});
export function PublicPracticeEditor({examples,onChange,error,kinds,difficulties,questionTypes}:{examples:PublicPracticeExample[];onChange:(value:PublicPracticeExample[])=>void;error:(key:string)=>ReactNode;kinds:Choice[];difficulties:Choice[];questionTypes:Choice[]}) {
    const patch=(index:number,next:Partial<PublicPracticeExample>)=>onChange(examples.map((item,i)=>i===index?{...item,...next}:item));
    return <><div className="pm-course-admin-section-heading"><h2>Public practice examples</h2><p>Interactive, unscored practice questions visible to visitors.</p></div>
    {examples.map((item,index)=>{const key=`presentation.practice_examples.${index}`;const type=item.question_type??'open_ended';
        const current={question_type:type,options:item.options??{},correct_option:item.correct_option??item.answer??'',option_explanations:item.option_explanations,explanation:item.explanation??''};
        const update=(next:Partial<PublicPracticeExample>)=>patch(index,{...current,kind:item.kind??'question',difficulty:item.difficulty??'Moderate',answer:null,...next});
        return <div className="pm-course-admin-repeat-card" key={item.id??index}>
            <div className="pm-course-admin-repeat-card-head"><strong>Question {index+1}</strong><button type="button" className="pm-course-admin-remove" onClick={()=>onChange(examples.filter((_,i)=>i!==index))}><Trash2 size={16}/> Remove</button></div>
            <div className="pm-course-admin-fields"><AdminChoice id={`${key}-kind`} label="Question format" value={item.kind??'question'} options={kinds.filter(o=>['question','scenario'].includes(o.value))} onChange={kind=>update({kind,...(kind==='question'?{scenario_text:'',scenario_video_url:''}:{})})}/>{error(`${key}.kind`)}<AdminChoice id={`${key}-difficulty`} label="Difficulty" value={item.difficulty??'Moderate'} options={difficulties} onChange={difficulty=>update({difficulty})}/>{error(`${key}.difficulty`)}</div>
            {item.kind==='scenario'&&<><label className="pm-admin-field"><span>Scenario text (optional)</span><textarea rows={4} maxLength={10000} value={item.scenario_text??''} onChange={e=>update({scenario_text:e.target.value})}/>{error(`${key}.scenario_text`)}</label><label className="pm-admin-field"><span>Scenario video URL (optional)</span><input type="url" maxLength={2000} value={item.scenario_video_url??''} onChange={e=>update({scenario_video_url:e.target.value})}/>{error(`${key}.scenario_video_url`)}</label></>}
            <label className="pm-admin-field"><span>Question</span><textarea required rows={3} maxLength={10000} value={item.question} onChange={e=>patch(index,{question:e.target.value})}/>{error(`${key}.question`)}</label>
            <QuestionAnswerFields questionTypes={questionTypes} id={key} value={current} onChange={update} error={field=>error(`${key}.${field}`)}/>
            {!isChoiceQuestion(type)&&<><label className="pm-admin-field"><span>Answer explanation (optional)</span><textarea rows={3} maxLength={10000} value={item.explanation??''} onChange={e=>update({explanation:e.target.value})}/>{error(`${key}.explanation`)}</label><label className="pm-admin-field"><span>Incorrect answer feedback (optional)</span><textarea rows={3} maxLength={10000} value={item.incorrect_feedback??''} onChange={e=>update({incorrect_feedback:e.target.value})}/>{error(`${key}.incorrect_feedback`)}</label></>}
        </div>;
    })}{error('presentation.practice_examples')}<button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={examples.length>=10 || !questionTypes.length} onClick={()=>onChange([...examples,newExample(questionTypes[0].value as QuestionType)])}><Plus size={16}/> Add question</button></>;
}
