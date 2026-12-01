import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Pilcrow, Heading2, Heading3, Bold, Italic, List, ListOrdered } from 'lucide-react';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { richFontSizes, preserveRichTextSource } from '@/components/learning/readingFormattingRanges';
import { renderEditor, serializeEditor } from './richTextEditorDom';

const commands = ['Paragraph','Heading','Subheading','Bold','Italic','Bullets','Numbered list'] as const;
type Command = typeof commands[number];
const commandIcons = {Paragraph:Pilcrow,Heading:Heading2,Subheading:Heading3,Bold,Italic,Bullets:List,'Numbered list':ListOrdered};
const editingCommands:Record<Command,[string,string?]>={Paragraph:['formatBlock','p'],Heading:['formatBlock','h3'],Subheading:['formatBlock','h4'],Bold:['bold'],Italic:['italic'],Bullets:['insertUnorderedList'],'Numbered list':['insertOrderedList']};
const sizes=richFontSizes.map(size=>({value:String(size),label:`${size} px`}));

/** Visual editor for the existing restricted text format. The editable DOM is owned by the browser. */
export function LessonFormatField({label,value,onChange,maxLength,rows,error,errorKey,iconToolbar:_iconToolbar=false}:{label:string;value:string;onChange:(value:string)=>void;maxLength:number;rows:number;error?:string;errorKey?:string;iconToolbar?:boolean}) {
    const id=useId();const field=useRef<HTMLDivElement>(null);const savedRange=useRef<Range|null>(null);
    const lastValue=useRef<string|null>(null);const lastSerialized=useRef('');const composing=useRef(false);
    const [message,setMessage]=useState('');const [active,setActive]=useState<Command[]>([]);
    useLayoutEffect(()=>{
        const root=field.current;if(!root||lastValue.current===value)return;
        renderEditor(root,value);lastValue.current=value;lastSerialized.current=serializeEditor(root);savedRange.current=null;
    },[value]);
    function remember(){
        const root=field.current;const selection=root?.ownerDocument.getSelection();
        if(!root||!selection?.rangeCount)return;
        const range=selection.getRangeAt(0);
        if(!root.contains(range.startContainer)||!root.contains(range.endContainer))return;
        savedRange.current=range.cloneRange();
        const doc=root.ownerDocument;const block=doc.queryCommandValue('formatBlock').toLowerCase();
        const next=commands.filter(command=>command==='Paragraph'?['p','div',''].includes(block):command==='Heading'?block==='h3':command==='Subheading'?block==='h4':doc.queryCommandState(editingCommands[command][0]));
        setActive(old=>old.join()===next.join()?old:next);
    }
    function restore(){
        const root=field.current;if(!root)return null;
        let range=savedRange.current;
        root.focus({preventScroll:true});const selection=root.ownerDocument.getSelection();if(!selection)return null;
        if(!range||!root.contains(range.startContainer)||!root.contains(range.endContainer)){range=root.ownerDocument.createRange();range.selectNodeContents(root);range.collapse(false);}
        selection.removeAllRanges();selection.addRange(range);return root;
    }
    function sync(){
        const root=field.current;if(!root||composing.current)return;
        const serialized=serializeEditor(root);
        if(lastSerialized.current===serialized){remember();return;}
        const next=preserveRichTextSource(lastValue.current??'',lastSerialized.current,serialized);
        if(Array.from(next).length>maxLength){
            renderEditor(root,lastValue.current??'');lastSerialized.current=serializeEditor(root);savedRange.current=null;restore();remember();setMessage(`Maximum ${maxLength} characters.`);return;
        }
        setMessage('');
        lastSerialized.current=serialized;lastValue.current=next;onChange(next);
        remember();
    }
    function execute(command:string,argument?:string){
        const root=restore();if(!root)return;const doc=root.ownerDocument;
        try{
            // Native editing commands keep the browser's selection and undo history.
            doc.execCommand('styleWithCSS',false,'false');
            if(command==='formatBlock'){
                if(doc.queryCommandState('insertUnorderedList'))doc.execCommand('insertUnorderedList');
                else if(doc.queryCommandState('insertOrderedList'))doc.execCommand('insertOrderedList');
            }
            if(!doc.execCommand(command,false,argument)){setMessage('This formatting action is not supported by your browser.');return;}
            sync();
        }catch{setMessage('Could not apply formatting. Please try again.');}
    }
    return <div className="pm-admin-field"><label id={`${id}-label`} htmlFor={id}>{label}</label>
        <div className="pm-import-format">
            <div className="pm-import-format-tools is-icon-toolbar" role="group" aria-label={`${label} formatting`}>
                {commands.map(command=>{const Icon=commandIcons[command];return <button key={command} type="button" className="pm-admin-button pm-admin-button-quiet" aria-pressed={active.includes(command)} aria-label={command} title={command} onMouseDown={event=>event.preventDefault()} onClick={()=>execute(...editingCommands[command])}><Icon size={18} aria-hidden="true"/></button>;})}
                <div className="pm-rich-size-control" onPointerDownCapture={remember}><PMDropdown id={`${id}-size`} value="" placeholder="Font size" aria-label={`${label} font size`} options={sizes} onValueChange={next=>{const index=richFontSizes.findIndex(size=>String(size)===next);if(index>=0)requestAnimationFrame(()=>execute('fontSize',String(index+1)));}}/></div>
            </div>
            <div id={id} ref={field} role="textbox" aria-multiline="true" aria-labelledby={`${id}-label`} aria-invalid={!!error||undefined} aria-describedby={error||message?`${id}-error`:undefined} contentEditable suppressContentEditableWarning spellCheck className="pm-rich-editor" style={{minHeight:`${Math.max(rows,3)*1.5}em`}} onInput={sync} onSelect={remember} onKeyUp={remember} onMouseUp={remember} onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;sync();}} onPaste={event=>{event.preventDefault();const text=event.clipboardData.getData('text/plain');if(text){remember();execute('insertText',text);}}} onDrop={event=>event.preventDefault()}/>
        </div>
        {(error||message)&&<small id={`${id}-error`} className="pm-admin-error" role="alert" data-course-error={error ? errorKey : undefined}>{error||message}</small>}
    </div>;
}
