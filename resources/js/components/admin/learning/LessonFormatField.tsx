import { useId, useRef, useState } from 'react';
import { LessonFormattedText } from '@/components/learning/LessonFormattedText';

const commands = ['Paragraph','Heading','Subheading','Bold','Italic','Bullets','Numbered list'] as const;
type Command = typeof commands[number];

/** Use restricted text markup, never arbitrary HTML. Keep the existing string fields. */
export function LessonFormatField({label,value,onChange,maxLength,rows,error,errorKey}:{label:string;value:string;onChange:(value:string)=>void;maxLength:number;rows:number;error?:string;errorKey?:string}) {
    const id=useId();const field=useRef<HTMLTextAreaElement>(null);const [preview,setPreview]=useState(false);const [message,setMessage]=useState('');
    function format(command:Command) {
        const input=field.current;if(!input)return;
        const start=input.selectionStart,end=input.selectionEnd;
        let from=start,to=end, replacement='';
        if(command==='Bold'||command==='Italic') {
            const marker=command==='Bold'?'**':'*';replacement=marker+value.slice(start,end)+marker;
        } else {
            from=value.lastIndexOf('\n',Math.max(0,start-1))+1;
            if(start===0)from=0;
            to=value.indexOf('\n',end);if(to<0)to=value.length;
            const lines=value.slice(from,to).split('\n');
            replacement=lines.map((line,i)=>{const clean=line.replace(/^(?:#{1,3} |[-*] |\d+\. )/,'');return (command==='Heading'?'## ':command==='Subheading'?'### ':command==='Bullets'?'- ':command==='Numbered list'?`${i+1}. `:'')+clean;}).join('\n');
        }
        const next=value.slice(0,from)+replacement+value.slice(to);
        if(next.length>maxLength){setMessage(`Maximum ${maxLength} characters.`);return;}
        setMessage('');onChange(next);
        requestAnimationFrame(()=>{const target=field.current;if(!target)return;target.focus();if((command==='Bold'||command==='Italic')&&start===end){const offset=command==='Bold'?2:1;target.setSelectionRange(from+offset,from+offset);}else target.setSelectionRange(from,from+replacement.length);});
    }
    return <div className="pm-admin-field"><label htmlFor={id}>{label}</label><div className="pm-import-format"><div className="pm-import-format-tools" role="group" aria-label={`${label} formatting`}>{commands.map(command=><button key={command} type="button" className="pm-admin-button pm-admin-button-quiet" disabled={preview} onMouseDown={event=>event.preventDefault()} onClick={()=>format(command)}>{command}</button>)}<button type="button" className="pm-admin-button" aria-pressed={preview} onClick={()=>setPreview(!preview)}>{preview?'Edit text':'Preview'}</button></div>{preview?<div className="pm-import-format-preview"><LessonFormattedText text={value}/></div>:<textarea id={id} ref={field} value={value} rows={rows} maxLength={maxLength} aria-invalid={!!error||undefined} onChange={event=>{setMessage('');onChange(event.target.value);}}/>}</div>{(error||message)&&<small className="pm-admin-error" role="alert" data-course-error={error ? errorKey : undefined}>{error||message}</small>}</div>;
}
