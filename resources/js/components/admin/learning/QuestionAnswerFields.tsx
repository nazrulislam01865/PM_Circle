import { QuestionOptionCard } from './QuestionOptionCard';
import { AdminChoice } from '@/components/admin/AdminChoice';
import { isChoiceQuestion, selectedLetters, toggleLetter, type QuestionType } from '@/components/learning/questionAnswerTypes';

export type AnswerFields = { question_type?: QuestionType; options: Record<string,string>; correct_option:string; option_explanations?:Record<string,string>|null; explanation?:string|null };
const letters=['A','B','C','D'];
const blankOptions=()=>({A:'',B:'',C:'',D:''});
export const blankOptionExplanations=(type:QuestionType='single_choice'):Record<string,string>|null=>type==='true_false'?{A:'',B:''}:isChoiceQuestion(type)?blankOptions():null;
export function newQuestionAnswers(type: QuestionType): AnswerFields {
    return {question_type:type, options:type==='true_false'?{A:'True',B:'False'}:isChoiceQuestion(type)?blankOptions():{}, correct_option:'', option_explanations:blankOptionExplanations(type), explanation:''};
}

/** Shared between standalone question editing and the bulk draft review. */
export function QuestionAnswerFields({id,value,onChange,error,questionTypes}:{id:string;value:AnswerFields;questionTypes:{value:string;label:string}[];onChange:(patch:Partial<Omit<AnswerFields,'explanation'>> & {explanation?:string})=>void;error:(field:string)=>React.ReactNode}) {
    const type=value.question_type??'single_choice';
    const choices = questionTypes.some(option => option.value === type) ? questionTypes : [...questionTypes, {value:type,label:`${type} (inactive)`,disabled:true}];
    const choice=isChoiceQuestion(type);
    const options:Record<string,string>=type==='true_false'?{A:'True',B:'False'}:value.options;
    const keys=type==='true_false'?['A','B']:letters;
    const selected=selectedLetters(value.correct_option);
    const changeCorrect=(letter:string)=>{
        const correct_option=type==='multiple_choice'?toggleLetter(value.correct_option,letter):letter;
        const old=selected.length===1?selected[0]:undefined;
        const legacy=old&&!value.option_explanations?.[old]?.trim()&&value.explanation?.trim();
        onChange({correct_option,...(legacy&&old&&correct_option!==value.correct_option?{option_explanations:{...blankOptionExplanations(type),...value.option_explanations,[old]:legacy},explanation:''}:{})});
    };
    return <div className="pm-course-admin-wide pm-question-answer-fields">
        <AdminChoice id={`${id}-type`} label="Question type" required value={type} options={choices} onChange={next=>{const selected=next as QuestionType;onChange({question_type:selected,correct_option:'',explanation:'',option_explanations:blankOptionExplanations(selected),options:selected==='true_false'?{A:'True',B:'False'}:isChoiceQuestion(selected)?(type==='true_false'?blankOptions():{...blankOptions(),...value.options}):{}});}}/>
        {error('question_type')}
        {choice?<><fieldset className="pm-question-option-list"><legend>{type==='multiple_choice'?'Answer options (select at least two correct)':'Answer options (select one correct)'}</legend>
            {keys.map(letter=>{
                const correct=selected.includes(letter);
                const reason=value.option_explanations?.[letter]??'';
                const legacy=correct&&selected.length===1&&!reason.trim()?value.explanation??'':'';
                return <QuestionOptionCard key={letter} label={type==='true_false'?options[letter]:`Option ${letter}`} name={`${id}-correct`} correct={correct} multiple={type==='multiple_choice'} onSelect={()=>changeCorrect(letter)}
                    answer={options[letter]} onAnswer={type==='true_false'?undefined:text=>onChange({options:{...value.options,[letter]:text}})} answerError={error(`options.${letter}`)}
                    explanation={reason||legacy} onExplanation={text=>onChange({option_explanations:{...blankOptionExplanations(type),...value.option_explanations,[letter]:text},...(legacy?{explanation:''}:{})})} explanationError={error(`option_explanations.${letter}`)}/>;
            })}</fieldset>{error('options')}{error('correct_option')}{error('option_explanations')}{error('explanation')}</>:
            <label className="pm-admin-field"><span>{type==='open_ended'?'Sample answer (self-review)':type==='fill_blank'?'Accepted answers (one per line)':'Correct numeric answer'}</span>{type==='numeric'?<input required inputMode="decimal" maxLength={100} value={value.correct_option} onChange={e=>onChange({correct_option:e.target.value})}/>:<textarea required rows={4} maxLength={10000} value={value.correct_option} onChange={e=>onChange({correct_option:e.target.value})}/>}{error('correct_option')}</label>}
    </div>;
}
