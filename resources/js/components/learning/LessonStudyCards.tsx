import { applicationUrl } from '@/lib/application-url';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RotateCcw } from 'lucide-react';
import { Link } from '@inertiajs/react';
import { CourseWorkspacePanel } from './CourseWorkspace';
import { QuestionScenario } from './QuestionScenario';
import { OptionExplanations, needsGeneralExplanation } from './OptionExplanations';
import { QuestionAnswerInput } from './QuestionAnswerInput';
import { answerLabel, questionTypeLabel } from './questionAnswerTypes';
import type { Cue, CueState, LessonFeedback, LessonQuestion } from './LessonWorkspaceTypes';

export function isCueDue(state?: {dueAt: string | null}) { return Boolean(state?.dueAt && Date.parse(state.dueAt) <= Date.now()); }

type CueResult = 'tried' | 'again' | 'got-it';

/** Two permanent faces: only the inner rotor moves, never the surrounding grid. */
function CueCard({ card, disabled, onTried, onResult }: {
    card: Cue;
    disabled: boolean;
    onTried: () => Promise<boolean>;
    onResult: (result: 'again' | 'got-it') => Promise<boolean>;
}) {
    const [flipped, setFlipped] = useState(false);
    const [expired, setExpired] = useState(false);
    const [hover, setHover] = useState(false);
    const [keyboard, setKeyboard] = useState(false);
    const [saving, setSaving] = useState(false);
    const face = useRef<HTMLButtonElement>(null);
    const close = () => { setFlipped(false); setExpired(false); };

    // The visual countdown keeps running while reading. At zero, only the
    // automatic return is deferred while a mouse or keyboard is on the card.
    useEffect(() => {
        if (flipped && expired && !hover && !keyboard && !saving && !disabled) {
            setFlipped(false);
            setExpired(false);
        }
    }, [flipped, expired, hover, keyboard, saving, disabled]);

    const flip = () => {
        if (flipped) { close(); return; }
        if (disabled) return;
        setExpired(false);
        setFlipped(true);
        void onTried();
    };
    const record = async (result: 'again' | 'got-it') => {
        if (disabled || saving) return;
        setSaving(true);
        try {
            if (await onResult(result)) {
                if (keyboard) face.current?.focus();
                close();
            } else {
                // Preserve the answer for a retry even if the countdown ended.
                setExpired(false);
            }
        } finally { setSaving(false); }
    };
    return <article className={`pm-lesson-cue${flipped ? ' is-flipped' : ''}`}
        onPointerEnter={event => { if (event.pointerType === 'mouse') setHover(true); }}
        onPointerLeave={() => setHover(false)}
        onPointerDown={event => { setKeyboard(false); if (event.pointerType !== 'mouse') setHover(false); }}
        onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') setKeyboard(true); }}
        onFocus={event => { if (event.target.matches(':focus-visible')) setKeyboard(true); }}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setKeyboard(false); }}>
        <button ref={face} type="button" className="pm-lesson-cue-face" aria-pressed={flipped}
            aria-label={flipped ? `Show question: ${card.answer}` : `Flip for answer: ${card.question}`}
            disabled={disabled && !flipped} onClick={flip}>
            <span className="pm-lesson-cue-rotor">
                <span className="pm-lesson-cue-side pm-lesson-cue-front" aria-hidden={flipped}>
                    <span className="pm-lesson-cue-label">Question</span>
                    <strong className="pm-lesson-cue-text">{card.question}</strong>
                    <span className="pm-lesson-cue-flip"><RotateCcw aria-hidden="true"/>Flip for answer</span>
                </span>
                <span className="pm-lesson-cue-side pm-lesson-cue-back" aria-hidden={!flipped}>
                    <span className="pm-lesson-cue-label">Answer</span>
                    <span className="pm-lesson-cue-text">{card.answer}</span>
                    <span className="pm-lesson-cue-back-footer">
                        <span className="pm-lesson-cue-countdown" aria-hidden="true">{flipped && <span onAnimationEnd={() => setExpired(true)}/>}</span>
                        <span className="pm-lesson-cue-flip"><RotateCcw aria-hidden="true"/>Flip to question</span>
                    </span>
                </span>
            </span>
        </button>
        {flipped && <div className="pm-lesson-cue-answer pm-course-workspace-actions">
            <button className="pm-guide-button is-outline" type="button" disabled={disabled || saving} onClick={() => void record('again')}>Review again</button>
            <button className="pm-guide-button is-outline" type="button" disabled={disabled || saving} onClick={() => void record('got-it')}>Got it</button>
        </div>}
    </article>;
}

export function CueCards({cards,state,reviewing,stopReview,disabled,onRecord,error}: {cards:Cue[];state:CueState;reviewing:boolean;stopReview:()=>void;disabled:boolean;onRecord:(key:string,result:CueResult)=>Promise<boolean>;error?:string}) {
    const [set,setSet]=useState(0);
    const displayed=reviewing?cards.filter(card=>isCueDue(state[card.key])):cards;
    const totalSets=Math.max(1,Math.ceil(displayed.length/3));
    const current=Math.min(set,totalSets-1);
    const tried=cards.filter(card=>state[card.key]).length;
    return <CourseWorkspacePanel className="pm-lesson-section" ><h2 id="lesson-cues">{reviewing?'Review due':'Cue cards'}</h2>
        <div className="pm-lesson-between"><p className="pm-learn-v3-meta">Think of your answer, then flip the card.</p><div className="pm-course-workspace-actions pm-lesson-cue-pagination"><span className="pm-learn-v3-meta">{tried} tried · {cards.length-tried} left</span><button type="button" className="pm-guide-button is-outline" aria-label="Previous cue card set" disabled={current===0} onClick={()=>setSet(current-1)}><ArrowLeft size={16}/></button><span className="pm-learn-v3-meta">{current+1} / {totalSets}</span><button type="button" className="pm-guide-button is-outline" aria-label="Next cue card set" disabled={current>=totalSets-1} onClick={()=>setSet(current+1)}><ArrowRight size={16}/></button></div></div>
        {displayed.length?<div className="pm-lesson-cue-grid">{displayed.slice(current*3,current*3+3).map(card=><CueCard key={card.key} card={card} disabled={disabled} onTried={()=>state[card.key]?Promise.resolve(true):onRecord(card.key,'tried')} onResult={result=>onRecord(card.key,result)}/>)}</div>:<p className="pm-learn-v3-meta">{reviewing?'No cards are due for review.':'No cue cards have been published for this lesson.'}</p>}
        {reviewing&&<button type="button" className="pm-guide-button is-outline pm-lesson-fit" onClick={stopReview}>All cue cards</button>}{error&&<p className="pm-course-lesson-error" role="alert">{error}</p>}
    </CourseWorkspacePanel>;
}

export function KnowledgeCheck({questions,feedback,choices,select,check,reset,complete,completed,busy,error,nextHref,nextLabel,preview=false}: {questions:LessonQuestion[];feedback:Record<number,LessonFeedback>;choices:Record<number,string>;select:(id:number,option:string)=>void;check:(question:LessonQuestion)=>void;reset:()=>Promise<boolean>;complete:()=>void;completed:boolean;busy:string|null;error?:string;nextHref:string;nextLabel:string;preview?:boolean}) {
    const [index,setIndex]=useState(0);
    const question=questions[index];
    const answer=question?feedback[question.id]:null;
    const checkedCount=questions.filter(q=>Boolean(feedback[q.id])).length;
    const allChecked=checkedCount===questions.length;
    const hasAnswers=questions.some(q=>Boolean(choices[q.id]||feedback[q.id]));
    const resetChecks=async()=>{if(await reset())setIndex(0);};
    return <CourseWorkspacePanel className="pm-lesson-section"><div className="pm-lesson-between"><h2 id="lesson-check">Knowledge check</h2>{questions.length>0&&<button type="button" className="pm-guide-button is-outline" disabled={busy!==null||!hasAnswers} onClick={()=>void resetChecks()}><RotateCcw size={16} aria-hidden="true"/>{busy==='reset-checks'?'Resetting…':'Reset'}</button>}</div>
        {question?<><QuestionScenario key={question.id} text={question.scenarioText} videoUrl={question.scenarioVideoUrl}/><fieldset className="pm-lesson-question" disabled={busy!==null||Boolean(answer)}><legend>{question.prompt}</legend><p className="pm-learn-v3-meta">Question {index+1} of {questions.length} · {questionTypeLabel(question.questionType)}{question.questionType==='multiple_choice'?' — select all that apply':''}</p><QuestionAnswerInput id={question.id} type={question.questionType} options={question.options} value={choices[question.id]??''} onChange={option=>select(question.id,option)}/></fieldset>
        <button className="pm-guide-button pm-lesson-end" type="button" disabled={busy!==null||!choices[question.id]?.trim()||Boolean(answer)} onClick={()=>check(question)}>{busy==='check'?'Checking…':'Check answer'}</button>
        {answer&&<div className={`pm-course-lesson-feedback ${answer.correct===null?'':answer.correct?'is-correct':'is-incorrect'}`} role="status"><strong>{answer.correct===null?'Sample answer (self-review)':answer.correct?'Correct answer':'Incorrect — correct answer:'} {(answer.correct===null||!answer.correct)&&answerLabel(question.questionType,question.options,answer.correctOption)}</strong>{needsGeneralExplanation(answer.correctOption,answer.optionExplanations)&&answer.explanation&&<p>{answer.explanation}</p>}{needsGeneralExplanation(answer.correctOption,answer.optionExplanations)&&answer.correct===false&&answer.correctExplanation&&answer.correctExplanation!==answer.explanation&&<p><strong>Why the correct answer is right: </strong>{answer.correctExplanation}</p>}<OptionExplanations options={question.options} correct={answer.correctOption} explanations={answer.optionExplanations}/></div>}
        {answer&&index<questions.length-1&&<button type="button" className="pm-guide-button is-outline pm-lesson-end" onClick={()=>setIndex(questions.findIndex((q,i)=>i>index&&!feedback[q.id])>-1?questions.findIndex((q,i)=>i>index&&!feedback[q.id]):index+1)}>Next question<ArrowRight size={14}/></button>}
        <div className="pm-lesson-question-nav"><button type="button" className="pm-guide-button is-outline" disabled={index===0} onClick={()=>setIndex(index-1)}><ArrowLeft size={14}/>Previous</button><div className="pm-lesson-question-numbers">{questions.map((q,i)=><button type="button" key={q.id} className={`pm-guide-button is-outline${feedback[q.id]?' is-checked':''}`} aria-current={i===index?'step':undefined} aria-label={`Question ${i+1}${feedback[q.id]?', checked':''}`} onClick={()=>setIndex(i)}>{i+1}</button>)}</div><button type="button" className="pm-guide-button is-outline" disabled={index===questions.length-1} onClick={()=>setIndex(index+1)}>Next<ArrowRight size={14}/></button></div></>:<p className="pm-learn-v3-meta">No knowledge questions are published for this lesson.</p>}
        {!preview&&<div className={`pm-lesson-finish${completed?' is-done':allChecked?' is-ready':''}`}>
            {completed?<><p className="pm-lesson-finish-status"><Check size={18} aria-hidden="true"/>Lesson completed</p><Link href={applicationUrl(nextHref)} className="pm-guide-button">{nextLabel}<ArrowRight size={16}/></Link></>
            :<><div><p className="pm-lesson-finish-status">{allChecked?'All questions checked — you can finish this lesson.':`${checkedCount} of ${questions.length} questions checked`}</p>{!allChecked&&<p className="pm-learn-v3-meta">Check every answer to finish the lesson.</p>}</div><button type="button" className="pm-guide-button" disabled={!allChecked||busy!==null} onClick={complete}>{busy==='complete'?'Saving…':<><Check size={16} aria-hidden="true"/>Complete lesson</>}</button></>}
        </div>}
        {error&&<p className="pm-course-lesson-error" role="alert">{error}</p>}
    </CourseWorkspacePanel>;
}
