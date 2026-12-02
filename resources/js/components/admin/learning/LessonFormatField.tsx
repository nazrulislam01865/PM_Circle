import { useId, useLayoutEffect, useRef, useState } from 'react';
import { Pilcrow, Heading2, Heading3, Bold, Italic, List, ListOrdered, Palette, Check } from 'lucide-react';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { richFontSizes, preserveRichTextSource, emptyDecoration, contentBoxStyle } from '@/components/learning/readingFormattingRanges';
import { renderEditor, serializeEditor, decorateContentBlocks } from './richTextEditorDom';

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
    const [decorationOpen,setDecorationOpen]=useState(false);
    const [colors,setColors]=useState({text:'none',background:'#e8f2fc',border:'none'});
    const [borderWidth,setBorderWidth]=useState('0');const [borderStyle,setBorderStyle]=useState('solid');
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
    const borderEnabled=colors.border!=='none'&&borderWidth!=='0';
    const decorationValue=colors.text==='none'&&colors.background==='none'&&!borderEnabled?emptyDecoration:[colors.text==='none'?'none':colors.text.slice(1),colors.background==='none'?'none':colors.background.slice(1),borderEnabled?colors.border.slice(1):'none',borderEnabled?borderWidth:'0',borderEnabled?borderStyle:'solid'].join(',');
    function openDecoration(){
        if(decorationOpen){setDecorationOpen(false);return;}
        const range=savedRange.current;const node=range?.startContainer;
        const element=node?.nodeType===1?node as HTMLElement:node?.parentElement;
        const current=element?.closest<HTMLElement>('[data-content-box]')?.dataset.contentBox;
        if(current){const [text,background,border,width,style]=current.split(',');const color=(value:string)=>value==='none'?'none':`#${value}`;setColors({text:color(text),background:color(background),border:color(border)});setBorderWidth(width);setBorderStyle(style);}
        setMessage('');setDecorationOpen(true);
    }
    function applyDecoration(clear=false){
        const root=restore();const selection=root?.ownerDocument.getSelection();const range=selection?.rangeCount?selection.getRangeAt(0):null;
        if(!root||!range||!decorateContentBlocks(root,range,clear?emptyDecoration:decorationValue)){setMessage('Select the paragraphs you want to decorate, or click inside an existing box.');return;}
        sync();renderEditor(root,lastValue.current??'');lastSerialized.current=serializeEditor(root);savedRange.current=null;setDecorationOpen(false);
    }
    const presets=[{label:'Blue',color:'#e8f2fc'},{label:'Green',color:'#e7f6ec'},{label:'Yellow',color:'#fff3c4'},{label:'Grey',color:'#f0f2f5'},{label:'None',color:'none'}];
    return <div className="pm-admin-field"><label id={`${id}-label`} htmlFor={id}>{label}</label>
        <div className="pm-import-format">
            <div className="pm-import-format-tools is-icon-toolbar" role="group" aria-label={`${label} formatting`}>
                {commands.map(command=>{const Icon=commandIcons[command];return <button key={command} type="button" className="pm-admin-button pm-admin-button-quiet" aria-pressed={active.includes(command)} aria-label={command} title={command} onMouseDown={event=>event.preventDefault()} onClick={()=>execute(...editingCommands[command])}><Icon size={18} aria-hidden="true"/></button>;})}
                <div className="pm-rich-size-control" onPointerDownCapture={remember}><PMDropdown id={`${id}-size`} value="" placeholder="Font size" aria-label={`${label} font size`} options={sizes} onValueChange={next=>{const index=richFontSizes.findIndex(size=>String(size)===next);if(index>=0)requestAnimationFrame(()=>execute('fontSize',String(index+1)));}}/></div>
                <button type="button" className="pm-admin-button pm-admin-button-quiet" aria-expanded={decorationOpen} onMouseDown={event=>event.preventDefault()} onClick={openDecoration}><Palette size={18} aria-hidden="true"/> Content box</button>
            </div>
            {decorationOpen&&<div className="pm-rich-decoration" role="group" aria-label="Content box decoration">
                <div className="pm-rich-decoration-heading"><strong>Content box</strong><small className="pm-admin-meta">Select text to style complete paragraphs as one box. Click inside a box to edit it.</small></div>
                <div className="pm-rich-decoration-presets" role="group" aria-label="Background presets">{presets.map(preset=><button key={preset.color} type="button" className="pm-rich-decoration-swatch" aria-pressed={colors.background===preset.color} onClick={()=>setColors(old=>({...old,background:preset.color}))}><span style={{backgroundColor:preset.color==='none'?undefined:preset.color}}>{colors.background===preset.color&&<Check size={14}/>}</span>{preset.label}</button>)}<label className="pm-rich-decoration-custom"><input type="color" aria-label="Custom background color" value={colors.background==='none'?'#ffffff':colors.background} onChange={event=>setColors(old=>({...old,background:event.target.value}))}/>Custom</label></div>
                <div className="pm-rich-content-box pm-rich-decoration-preview" style={contentBoxStyle(decorationValue)}><strong>Preview</strong><span>This entire section will have the selected appearance.</span></div>
                <details className="pm-rich-decoration-advanced"><summary>Customize text and border</summary><div className="pm-rich-decoration-controls">
                    {(['text','border'] as const).map(key=><div key={key} className="pm-rich-decoration-color"><label htmlFor={`${id}-${key}`}>{key==='text'?'Text color':'Border color'}</label><input id={`${id}-${key}`} type="color" value={colors[key]==='none'?(key==='text'?'#172033':'#0866bd'):colors[key]} onChange={event=>{setColors(old=>({...old,[key]:event.target.value}));if(key==='border'&&borderWidth==='0')setBorderWidth('1');}}/><button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={()=>{setColors(old=>({...old,[key]:'none'}));if(key==='border')setBorderWidth('0');}}>Default</button></div>)}
                    <div className="pm-admin-field"><label htmlFor={`${id}-border-width`}>Border width</label><PMDropdown id={`${id}-border-width`} value={borderWidth} placeholder="Border width" options={[0,1,2,3,4].map(n=>({value:String(n),label:n?`${n} px`:'No border'}))} onValueChange={next=>{setBorderWidth(next);if(next!=='0'&&colors.border==='none')setColors(old=>({...old,border:'#0866bd'}));}}/></div>
                    <div className="pm-admin-field"><label htmlFor={`${id}-border-style`}>Border style</label><PMDropdown id={`${id}-border-style`} value={borderStyle} placeholder="Border style" options={['solid','dashed','dotted'].map(value=>({value,label:value.charAt(0).toUpperCase()+value.slice(1)}))} onValueChange={setBorderStyle}/></div>
                </div></details>
                <div className="pm-course-admin-row-actions"><button type="button" className="pm-admin-button" onClick={()=>applyDecoration(true)}>Remove box</button><button type="button" className="pm-admin-button pm-admin-button-primary" onClick={()=>applyDecoration()}>Apply box</button></div>
            </div>}
            <div id={id} ref={field} role="textbox" aria-multiline="true" aria-labelledby={`${id}-label`} aria-invalid={!!error||undefined} aria-describedby={error||message?`${id}-error`:undefined} contentEditable suppressContentEditableWarning spellCheck className="pm-rich-editor" style={{minHeight:`${Math.max(rows,3)*1.5}em`}} onInput={sync} onSelect={remember} onKeyUp={remember} onMouseUp={remember} onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;sync();}} onPaste={event=>{event.preventDefault();const text=event.clipboardData.getData('text/plain');if(text){remember();execute('insertText',text);}}} onDrop={event=>event.preventDefault()}/>
        </div>
        {(error||message)&&<small id={`${id}-error`} className="pm-admin-error" role="alert" data-course-error={error ? errorKey : undefined}>{error||message}</small>}
    </div>;
}
