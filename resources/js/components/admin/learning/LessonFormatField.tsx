import { applicationUrl } from '@/lib/application-url';
import '@/../css/pm-lesson-figures.css';
import { useId, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Link2, Pilcrow, Heading2, Heading3, Bold, Italic, List, ListOrdered, Palette, Check, Underline, Strikethrough, Superscript, Subscript, AlignLeft, AlignCenter, AlignRight, AlignJustify, IndentIncrease, IndentDecrease, Undo2, Redo2, ImagePlus, ArrowRightToLine, Trash2 } from 'lucide-react';
import { PMDropdown } from '@/components/pm/PMDropdown';
import { richFontSizes, preserveRichTextSource, emptyDecoration, contentBoxStyle } from '@/components/learning/readingFormattingRanges';
import { figureAt, figureTemplates } from '@/components/learning/richFigures';
import { richLinkUrl } from '@/components/learning/readingFormattingRanges';
import { editorMediaUrl } from '@/components/learning/readingFormattingRanges';
import { FigureSourcePanel } from './FigureSourcePanel';
import { courseClipboardParts } from './courseClipboard';
import { tidyFormattedText } from '@/components/learning/tidyFormattedText';
import { renderEditor, serializeEditor, decorateContentBlocks, createEditorFigure, createEditorImage, readEditorImage } from './richTextEditorDom';

const commands = ['Paragraph','Heading','Subheading','Bold','Italic','Underline','Strike','Superscript','Subscript','Bullets','Numbered list'] as const;
type Command = typeof commands[number];
const commandIcons = {Paragraph:Pilcrow,Heading:Heading2,Subheading:Heading3,Bold,Italic,Underline,Strike:Strikethrough,Superscript,Subscript,Bullets:List,'Numbered list':ListOrdered};
const editingCommands:Record<Command,[string,string?]>={Paragraph:['formatBlock','p'],Heading:['formatBlock','h3'],Subheading:['formatBlock','h4'],Bold:['bold'],Italic:['italic'],Underline:['underline'],Strike:['strikeThrough'],Superscript:['superscript'],Subscript:['subscript'],Bullets:['insertUnorderedList'],'Numbered list':['insertOrderedList']};
const sizes=richFontSizes.map(size=>({value:String(size),label:`${size} px`}));

/** Visual editor for the existing restricted text format. The editable DOM is owned by the browser. */
export function LessonFormatField({label,value,onChange,maxLength,rows,error,errorKey,iconToolbar:_iconToolbar=false,compact=false,disabled=false,className='',children,courseId,mediaScope='lesson',uploadUrl,onUploadBusyChange}:{compact?:boolean;disabled?:boolean;className?:string;children?:ReactNode;label:ReactNode;value:string;onChange:(value:string)=>void;maxLength:number;rows:number;error?:string;errorKey?:string;iconToolbar?:boolean;courseId?:number;mediaScope?:'public'|'lesson';uploadUrl?:string;onUploadBusyChange?:(id:string,busy:boolean)=>void}) {
    const id=useId();const field=useRef<HTMLDivElement>(null);const savedRange=useRef<Range|null>(null);
    const lastValue=useRef<string|null>(null);const lastSerialized=useRef('');const composing=useRef(false);
    const fileInput=useRef<HTMLInputElement>(null);const selectedImage=useRef<HTMLElement|null>(null);
    const drag=useRef<{image:HTMLElement;x:number;width:number;container:number}|null>(null);
    const [imageWidth,setImageWidth]=useState<number|null>(null);const [imageAlt,setImageAlt]=useState('');const [uploading,setUploading]=useState(false);const uploadLock=useRef(false);
    const [message,setMessage]=useState('');const [active,setActive]=useState<Command[]>([]);
    const [decorationOpen,setDecorationOpen]=useState(false);
    const selectedFigure=useRef<HTMLElement|null>(null);const [figureSource,setFigureSource]=useState<string|null>(null);const [linkValue,setLinkValue]=useState<string|null>(null);
    const [colors,setColors]=useState({text:'none',background:'#e8f2fc',border:'none'});
    const [borderWidth,setBorderWidth]=useState('0');const [borderStyle,setBorderStyle]=useState('solid');
    useLayoutEffect(()=>{
        const root=field.current;if(!root||lastValue.current===value)return;
        renderEditor(root,value);lastValue.current=value;lastSerialized.current=serializeEditor(root);savedRange.current=null;selectedImage.current=null;setImageWidth(null);selectedFigure.current=null;setFigureSource(null);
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
        const next=tidyFormattedText(preserveRichTextSource(lastValue.current??'',lastSerialized.current,serialized));
        if(Array.from(next).length>maxLength){
            chooseImage(null);renderEditor(root,lastValue.current??'');lastSerialized.current=serializeEditor(root);savedRange.current=null;restore();remember();setMessage(`Maximum ${maxLength} characters.`);return;
        }
        setMessage('');
        lastSerialized.current=serialized;lastValue.current=next;onChange(next);
        remember();
    }
    function execute(command:string,argument?:string){
        if(disabled)return;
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
    function chooseImage(image:HTMLElement|null){
        selectedImage.current?.classList.remove('is-selected');selectedImage.current=image;
        const data=image&&readEditorImage(image);setImageWidth(data?data.width:null);setImageAlt(data?data.alt:'');image?.classList.add('is-selected');
    }
    function chooseFigure(figure:HTMLElement|null){
        selectedFigure.current?.classList.remove('is-selected');selectedFigure.current=figure;figure?.classList.add('is-selected');setFigureSource(figure?.dataset.richFigure??null);
    }
    function updateFigure(){
        const figure=selectedFigure.current;const source=(figureSource??'').trim();const lines=source.split('\n');
        if(!figure||!field.current?.contains(figure))return;
        if(figureAt(lines,0)?.length!==lines.length){setMessage('This cannot be drawn yet. Keep the marks at the start of the lines and the | between the parts. A chart needs one number with the same unit in every part.');return;}
        const next=createEditorFigure(figure.ownerDocument,source);figure.replaceWith(next);setMessage('');sync();chooseFigure(null);
    }
    function removeFigure(){selectedFigure.current?.remove();chooseFigure(null);sync();}
    function insertFigure(kind:string){
        const source=figureTemplates.find(item=>item.value===kind)?.source;const root=restore();const selection=root?.ownerDocument.getSelection();if(!source||!root||!selection?.rangeCount)return;
        // Figures stand between paragraphs, after the one that holds the cursor.
        let node:Node|null=selection.getRangeAt(0).endContainer;while(node&&node.parentNode!==root&&node!==root)node=node.parentNode;
        const figure=createEditorFigure(root.ownerDocument,source);
        if(node&&node!==root)node.parentNode?.insertBefore(figure,node.nextSibling);else root.append(figure);
        if(!figure.nextSibling){const last=root.ownerDocument.createElement('p');last.append(root.ownerDocument.createElement('br'));root.append(last);}
        sync();if(root.contains(figure))chooseFigure(figure);
    }
    function openLink(){
        if(linkValue!==null){setLinkValue(null);return;}
        const node=savedRange.current?.startContainer;const element=node?.nodeType===1?node as HTMLElement:node?.parentElement;
        setMessage('');setLinkValue(element?.closest('a')?.getAttribute('href')??'https://');
    }
    function applyLink(url:string){
        const address=url.trim();
        if(address&&!richLinkUrl.test(address)){setMessage('Enter a full web address that starts with https://.');return;}
        if(address&&(!savedRange.current||savedRange.current.collapsed)){setMessage('Select the words that should become the link first.');return;}
        execute(address?'createLink':'unlink',address||undefined);setLinkValue(null);
    }
    function resizeImage(width:number,commit=true){
        const image=selectedImage.current;if(!image||!field.current?.contains(image))return;
        const next=Math.max(10,Math.min(100,Math.round(width)));image.dataset.width=String(next);image.style.width=`${next}%`;setImageWidth(next);if(commit)sync();
    }
    function imagePointerDown(event:ReactPointerEvent<HTMLDivElement>){
        const target=event.target instanceof HTMLElement?event.target:null;const image=target?.closest<HTMLElement>('[data-rich-image]')??null;
        chooseFigure(target?.closest<HTMLElement>('[data-rich-figure]')??null);
        if(!image){chooseImage(null);return;}chooseImage(image);
        if(target?.classList.contains('pm-rich-image-handle')){event.preventDefault();const parent=image.parentElement;if(!parent)return;const container=parent.getBoundingClientRect().width;if(container<=0)return;drag.current={image,x:event.clientX,width:image.getBoundingClientRect().width,container};event.currentTarget.setPointerCapture(event.pointerId);}
    }
    function imagePointerMove(event:ReactPointerEvent<HTMLDivElement>){const state=drag.current;if(state)resizeImage((state.width+event.clientX-state.x)/state.container*100,false);}
    function finishResize(){if(drag.current){drag.current=null;sync();}}
    async function uploadImage(file?:File){
        if(!file||uploadLock.current)return;
        await insertClipboardParts([file]);
    }
    async function insertClipboardParts(parts:(string|File)[]){
        if(compact)parts=parts.filter(part=>typeof part==='string');
        if(uploadLock.current)return;
        const initial=field.current;if(!initial)return;
        const insertionRange=savedRange.current?.cloneRange()??null;
        const hasImages=parts.some(part=>typeof part!=='string');
        if(!hasImages){execute('insertText',parts.join(''));return;}
        uploadLock.current=true;setUploading(true);onUploadBusyChange?.(id,true);setMessage('');
        let failure='';
        try{
            // Collect uploaded URLs first, then insert in clipboard order at the original selection.
            const ready:(string|{url:string;width:number;alt:string})[]=[];
            for(const part of parts){
                if(typeof part==='string'){ready.push(part);continue;}
                if(!['image/jpeg','image/png','image/webp'].includes(part.type)||!part.size||part.size>5*1024*1024){failure='Choose a JPG, PNG or WebP image up to 5 MB.';continue;}
                try{
                    const body=new FormData();body.append('image',part);body.append('scope',mediaScope);
                    const endpoint=uploadUrl??(courseId?`/admin/learning/courses/${courseId}/editor-media`:'/admin/learning/editor-media/draft');
                    const response=await fetch(applicationUrl(endpoint),{method:'POST',credentials:'same-origin',headers:{Accept:'application/json','X-CSRF-TOKEN':document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content??'','X-Requested-With':'XMLHttpRequest'},body});
                    const data=await response.json().catch(()=>null);
                    if(!response.ok||typeof data?.url!=='string'||!editorMediaUrl.test(data.url))throw new Error(response.status===419?'Your session expired. Reload before retrying.':response.status===413?'The image exceeds the server upload limit.':response.status===429?'Too many uploads. Please try again shortly.':response.status===422?(data?.errors?.image?.[0]??data?.message??'Choose a supported image within the size limits.'):'Image upload failed. Please retry.');
                    ready.push({url:data.url,width:75,alt:'Course illustration'});
                }catch(error){failure=error instanceof Error?error.message:'Image upload failed. Please retry.';}
            }
            if(field.current!==initial||!ready.length)return;
            savedRange.current=insertionRange;
            const root=restore();const selection=root?.ownerDocument.getSelection();if(!root||!selection?.rangeCount)return;
            const range=selection.getRangeAt(0);range.deleteContents();
            const fragment=root.ownerDocument.createDocumentFragment();let lastImage:HTMLElement|null=null;
            for(const part of ready){
                if(typeof part==='string')fragment.append(root.ownerDocument.createTextNode(part));
                else{lastImage=createEditorImage(root.ownerDocument,part);fragment.append(lastImage);}
            }
            const last=fragment.lastChild;if(last){range.insertNode(fragment);range.setStartAfter(last);range.collapse(true);selection.removeAllRanges();selection.addRange(range);sync();if(lastImage&&root.contains(lastImage))chooseImage(lastImage);}
        }finally{uploadLock.current=false;setUploading(false);onUploadBusyChange?.(id,false);if(fileInput.current)fileInput.current.value='';if(failure)setMessage(failure);}
    }
    function changeParagraph(align?:string,indentDelta=0){
        const root=restore();const selection=root?.ownerDocument.getSelection();if(!root||!selection?.rangeCount)return;
        const range=selection.getRangeAt(0);const elements=Array.from(root.querySelectorAll<HTMLElement>('p,h3,h4,li,div:not([data-content-box])')).filter(el=>range.intersectsNode(el)&&!el.querySelector('p,h3,h4,li,div'));
        if(!elements.length){execute('formatBlock','p');return;}
        for(const el of elements){if(align)el.style.textAlign=align;if(indentDelta){const indent=Math.max(0,Math.min(6,(Number(el.dataset.indent)||0)+indentDelta));el.dataset.indent=String(indent);el.style.paddingInlineStart=indent?`${indent*1.5}em`:'';}}
        sync();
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
        sync();chooseImage(null);renderEditor(root,lastValue.current??'');lastSerialized.current=serializeEditor(root);savedRange.current=null;setDecorationOpen(false);
    }
    const presets=[{label:'Blue',color:'#e8f2fc'},{label:'Green',color:'#e7f6ec'},{label:'Yellow',color:'#fff3c4'},{label:'Grey',color:'#f0f2f5'},{label:'None',color:'none'}];
    return <div className={`pm-admin-field ${compact?'pm-rich-compact':''} ${className}`}><label id={`${id}-label`} htmlFor={id}>{label}</label>
        <div className="pm-import-format">
            <div className="pm-import-format-tools is-icon-toolbar" role="group" aria-label="Text formatting">
                {commands.filter(command=>!compact||!['Paragraph','Heading','Subheading','Superscript','Subscript'].includes(command)).map(command=>{const Icon=commandIcons[command];return <button key={command} type="button" className="pm-admin-button pm-admin-button-quiet" aria-pressed={active.includes(command)} aria-label={command} title={command} onMouseDown={event=>event.preventDefault()} onClick={()=>execute(...editingCommands[command])}><Icon size={18} aria-hidden="true"/></button>;})}
                {!compact&&<>{([{label:'Align left',icon:AlignLeft,align:'left'},{label:'Align center',icon:AlignCenter,align:'center'},{label:'Align right',icon:AlignRight,align:'right'},{label:'Justify',icon:AlignJustify,align:'justify'}]).map(({label,icon:Icon,align})=><button key={align} type="button" className="pm-admin-button pm-admin-button-quiet" aria-label={label} title={label} onMouseDown={e=>e.preventDefault()} onClick={()=>changeParagraph(align)}><Icon size={18}/></button>)}
                <button type="button" className="pm-admin-button pm-admin-button-quiet" title="Increase indent" aria-label="Increase indent" onMouseDown={e=>e.preventDefault()} onClick={()=>changeParagraph(undefined,1)}><IndentIncrease size={18}/></button>
                <button type="button" className="pm-admin-button pm-admin-button-quiet" title="Decrease indent" aria-label="Decrease indent" onMouseDown={e=>e.preventDefault()} onClick={()=>changeParagraph(undefined,-1)}><IndentDecrease size={18}/></button>
                <button type="button" className="pm-admin-button pm-admin-button-quiet" title="Insert tab" aria-label="Insert tab" onMouseDown={e=>e.preventDefault()} onClick={()=>execute('insertText','\t')}><ArrowRightToLine size={18}/></button></>}
                <button type="button" className="pm-admin-button pm-admin-button-quiet" title="Undo" aria-label="Undo" onMouseDown={e=>e.preventDefault()} onClick={()=>execute('undo')}><Undo2 size={18}/></button>
                <button type="button" className="pm-admin-button pm-admin-button-quiet" title="Redo" aria-label="Redo" onMouseDown={e=>e.preventDefault()} onClick={()=>execute('redo')}><Redo2 size={18}/></button>
                {!compact&&<><input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>void uploadImage(e.target.files?.[0])}/>
                <button type="button" className="pm-admin-button pm-admin-button-quiet" disabled={uploading} title="Insert image: JPG, PNG or WebP, up to 5 MB" onMouseDown={e=>e.preventDefault()} onClick={()=>fileInput.current?.click()}><ImagePlus size={18}/>{uploading?'Uploading…':'Image (max 5 MB)'}</button></>}
                <button type="button" className="pm-admin-button pm-admin-button-quiet" aria-expanded={linkValue!==null} title="Link" aria-label="Link" onMouseDown={e=>e.preventDefault()} onClick={openLink}><Link2 size={18} aria-hidden="true"/></button>
                {!compact&&<>{mediaScope==='lesson'&&<div className="pm-rich-size-control" onPointerDownCapture={remember}><PMDropdown id={`${id}-figure`} value="" placeholder="Figure" aria-label={`${label} insert figure`} options={figureTemplates.map(({value,label})=>({value,label}))} onValueChange={next=>requestAnimationFrame(()=>insertFigure(next))}/></div>}
                <div className="pm-rich-size-control" onPointerDownCapture={remember}><PMDropdown id={`${id}-size`} value="" placeholder="Font size" aria-label={`${label} font size`} options={sizes} onValueChange={next=>{const index=richFontSizes.findIndex(size=>String(size)===next);if(index>=0)requestAnimationFrame(()=>execute('fontSize',String(index+1)));}}/></div>
                <button type="button" className="pm-admin-button pm-admin-button-quiet" aria-expanded={decorationOpen} onMouseDown={event=>event.preventDefault()} onClick={openDecoration}><Palette size={18} aria-hidden="true"/> Content box</button></>}
            </div>
            {imageWidth!==null&&<div className="pm-rich-image-controls" role="group" aria-label="Selected image formatting"><label className="pm-admin-field"><span>Image width ({imageWidth}%)</span><input type="range" min={10} max={100} value={imageWidth} onChange={e=>resizeImage(Number(e.target.value))}/></label><label className="pm-admin-field"><span>Alternative text</span><input maxLength={200} value={imageAlt} onChange={e=>{const image=selectedImage.current;if(!image)return;setImageAlt(e.target.value);image.dataset.alt=e.target.value;const img=image.querySelector('img');if(img)img.alt=e.target.value;sync();}}/></label><button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={()=>{selectedImage.current?.remove();chooseImage(null);sync();}}><Trash2 size={16}/> Remove image</button></div>}
            {linkValue!==null&&<div className="pm-rich-image-controls" role="group" aria-label="Link"><label className="pm-admin-field"><span>Web address</span><input type="url" maxLength={1990} value={linkValue} onChange={e=>setLinkValue(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();applyLink(linkValue);}}}/></label><button type="button" className="pm-admin-button pm-admin-button-primary" onClick={()=>applyLink(linkValue)}>Apply link</button><button type="button" className="pm-admin-button pm-admin-button-quiet" onClick={()=>applyLink('')}>Remove link</button></div>}
            {figureSource!==null&&<FigureSourcePanel source={figureSource} onChange={setFigureSource} onUpdate={updateFigure} onRemove={removeFigure}/>}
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
            <div id={id} ref={field} role="textbox" aria-multiline="true" aria-labelledby={`${id}-label`} aria-invalid={!!error||undefined} aria-describedby={error||message?`${id}-error`:undefined} contentEditable={!uploading&&!disabled} aria-disabled={disabled||undefined} suppressContentEditableWarning spellCheck className="pm-rich-editor" style={{minHeight:`${Math.max(rows,3)*1.5}em`}} onPointerDown={imagePointerDown} onPointerMove={imagePointerMove} onPointerUp={finishResize} onPointerCancel={finishResize} onInput={sync} onSelect={remember} onKeyUp={remember} onMouseUp={remember} onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;sync();}} onPaste={event=>{event.preventDefault();if(uploadLock.current)return;remember();const parts=courseClipboardParts(event.clipboardData,event.currentTarget.ownerDocument);if(parts.length)void insertClipboardParts(parts);}} onDrop={event=>event.preventDefault()}/>
        </div>
        {(error||message)&&<small id={`${id}-error`} className="pm-admin-error" role="alert" data-course-error={error ? errorKey : undefined}>{error||message}</small>}{children}
    </div>;
}
