import { applicationUrl } from '@/lib/application-url';
import { imageToken, parseRichImage, paragraphFormat, paragraphStyle, type RichImage } from '../../learning/readingFormattingRanges';
import { figureAt } from '../../learning/richFigures';
import { linkFromClasses, richLinkUrl, contentBoxLines, contentBoxStyle, inlinePieces, richFontSizes, decorationFromClasses, decorationStyle, validDecoration, emptyDecoration, type RichFontSize } from '../../learning/readingFormattingRanges';

type Style = {bold:boolean;italic:boolean;underline?:boolean;strike?:boolean;script?:'sup'|'sub';size?:RichFontSize;decoration?:string;link?:string};
const base:Style={bold:false,italic:false};
const blocks=new Set(['P','DIV','H1','H2','H3','H4','H5','H6','LI','UL','OL','BLOCKQUOTE']);

/** Construct DOM nodes from trusted tags and escaped text, never from HTML strings. */
export function renderEditor(root:HTMLElement,value:string) {
    const doc=root.ownerDocument;const fragment=doc.createDocumentFragment();let list:HTMLElement|null=null;let box:HTMLElement|null=null;let boxSpec:string|undefined;
    const all=contentBoxLines(value),raw=all.map(line=>line.raw.replace(/\r$/,''));
    for(let index=0;index<all.length;index++){
        const line=all[index],figure=figureAt(raw,index);
        if(figure){
            fragment.append(createEditorFigure(doc,raw.slice(index,index+figure.length).join('\n')));index+=figure.length-1;list=null;box=null;boxSpec=undefined;
            // Leaves a line to type on when the text ends with a figure.
            if(index===all.length-1){const last=doc.createElement('p');last.append(doc.createElement('br'));fragment.append(last);}
            continue;
        }
        const decorated=line;let block:HTMLElement;
        if(decorated.decoration!==boxSpec){list=null;box=null;boxSpec=decorated.decoration;if(boxSpec){box=createContentBox(doc,boxSpec);fragment.append(box);}}
        const parent=box??fragment;
        if(line.kind==='ul'||line.kind==='ol'){
            if(!list||list.tagName.toLowerCase()!==line.kind){list=doc.createElement(line.kind);parent.append(list);}
            block=doc.createElement('li');list.append(block);
        }else{list=null;block=doc.createElement(line.kind);parent.append(block);}
        const paragraph=paragraphFormat(decorated.text);
        Object.assign(block.style,paragraphStyle(paragraph.align,paragraph.indent));block.dataset.indent=String(paragraph.indent);
        for(const piece of inlinePieces(paragraph.text)){
            if(piece.markup)continue;
            if(piece.image){block.append(createEditorImage(doc,piece.image));continue;}
            let child:Node=doc.createTextNode(piece.text);
            const wrap=(tag:string)=>{const element=doc.createElement(tag);element.append(child);child=element;return element;};
            if(piece.classes.includes('pm-reading-bold'))wrap('strong');
            if(piece.classes.includes('pm-reading-italic'))wrap('em');
            if(piece.classes.includes('pm-reading-underline'))wrap('u');
            if(piece.classes.includes('pm-reading-strike'))wrap('s');
            if(piece.classes.includes('pm-reading-sup'))wrap('sup');
            if(piece.classes.includes('pm-reading-sub'))wrap('sub');
            const link=linkFromClasses(piece.classes);if(link){const anchor=wrap('a');anchor.setAttribute('href',link);anchor.className='pm-rich-link';}
            const size=piece.classes.filter(name=>name.startsWith('pm-rich-size-')).at(-1);
            if(size){const index=richFontSizes.indexOf(Number(size.slice(13)) as RichFontSize);if(index>=0)wrap('font').setAttribute('size',String(index+1));}
            const decoration=decorationFromClasses(piece.classes);
            if(decoration && decoration!==emptyDecoration){const span=wrap('span');span.dataset.decoration=decoration;Object.assign(span.style,decorationStyle(decoration));}
            block.append(child);
        }
        if(!block.hasChildNodes())block.append(doc.createElement('br'));
    }
    root.replaceChildren(fragment);
}

function styleFor(element:HTMLElement,previous:Style):Style {
    const style={...previous};const tag=element.tagName;
    if(tag==='B'||tag==='STRONG')style.bold=true;
    if(tag==='I'||tag==='EM')style.italic=true;
    if(tag==='A'&&richLinkUrl.test(element.getAttribute('href')??''))style.link=element.getAttribute('href')??undefined;
    if(tag==='U'||element.style.textDecorationLine.includes('underline'))style.underline=true;
    if(['S','STRIKE','DEL'].includes(tag)||element.style.textDecorationLine.includes('line-through'))style.strike=true;
    if(tag==='SUP'||tag==='SUB')style.script=tag==='SUP'?'sup':'sub';
    if(element.style.fontWeight)style.bold=element.style.fontWeight==='bold'||Number(element.style.fontWeight)>=600;
    if(element.style.fontStyle)style.italic=element.style.fontStyle==='italic';
    if(tag==='FONT'){
        const index=Number(element.getAttribute('size'))-1;if(richFontSizes[index])style.size=richFontSizes[index];
    }
    // Browsers sometimes normalize font tags into spans during editing.
    const css=element.style.fontSize;
    const size=css.endsWith('px')?Number.parseFloat(css):undefined;
    if(richFontSizes.includes(size as RichFontSize))style.size=size as RichFontSize;
    if(element.dataset.decoration && validDecoration(element.dataset.decoration))style.decoration=element.dataset.decoration;
    return style;
}
function escapeText(text:string):string {return text.replace(/[\\*\[]/g,character=>`\\${character}`);}
function formatted(text:string,style:Style):string {
    let result=escapeText(text);if(!result)return result;
    if(style.bold&&style.italic)result=`[b][i]${result}[/i][/b]`;
    else if(style.bold)result=`[b]${result}[/b]`;
    else if(style.italic)result=`[i]${result}[/i]`;
    if(style.underline)result=`[u]${result}[/u]`;
    if(style.strike)result=`[s]${result}[/s]`;
    if(style.script)result=`[${style.script}]${result}[/${style.script}]`;
    if(style.size)result=`[size=${style.size}]${result}[/size]`;
    if(style.decoration && style.decoration!==emptyDecoration)result=`[decor=${style.decoration}]${result}[/decor]`;
    if(style.link)result=`[link=${style.link}]${result}[/link]`;
    return result;
}

/** Serialize browser editing commands back to the existing string-based storage. */
export function serializeEditor(root:HTMLElement):string {
    const lines:string[]=[];let runs:{text:string;style:Style;image?:RichImage}[]=[];
    let prefix='';let boxSpec:string|undefined;let paragraphMarker='';
    const flush=(force=false)=>{
        if(!runs.length&&!force)return;
        let line=runs.map(run=>run.image?imageToken(run.image):formatted(run.text,run.style)).join('');
        if(!prefix&&/^(?:#{2,3} |- |\d+\. )/.test(line))line=`\\${line}`;
        lines.push(prefix+(boxSpec&&(line||prefix)?`[box=${boxSpec}]`:'')+paragraphMarker+line);runs=[];
    };
    const append=(text:string,style:Style)=>{
        const parts=text.replace(/\u00a0/g,' ').split('\n');
        for(let i=0;i<parts.length;i++){
            if(i)flush(true);if(!parts[i])continue;
            const last=runs.at(-1);
            if(last&&!last.image&&JSON.stringify(last.style)===JSON.stringify(style))last.text+=parts[i];
            else runs.push({text:parts[i],style});
        }
    };
    function visit(node:Node,style:Style,list?:{ordered:boolean;index:number}){
        if(node.nodeType===3){append(node.textContent??'',style);return;}
        if(node.nodeType!==1)return;
        const el=node as HTMLElement;const tag=el.tagName;
        if(el.dataset.richImage){const image=readEditorImage(el);if(image)runs.push({text:'',style:base,image});return;}
        if(el.dataset.richFigure){flush();lines.push(...el.dataset.richFigure.split('\n'));return;}
        if(['SCRIPT','STYLE','IFRAME','OBJECT','IMG','VIDEO','SVG'].includes(tag))return;
        if(tag==='BR'){if(el.nextSibling||el.previousSibling)flush(true);return;}
        const next=styleFor(el,style);
        if(el.dataset.contentBox&&validDecoration(el.dataset.contentBox)){
            flush();const previous=boxSpec;boxSpec=el.dataset.contentBox;
            for(const child of Array.from(el.childNodes))visit(child,next,list);
            flush();boxSpec=previous;return;
        }
        if(tag==='UL'||tag==='OL'){
            flush();const previous=prefix;prefix='';const context={ordered:tag==='OL',index:0};
            for(const child of Array.from(el.childNodes))visit(child,next,context);
            flush();prefix=previous;return;
        }
        if(blocks.has(tag)){
            flush();const before=lines.length,previous=prefix,previousParagraph=paragraphMarker;
            const align=el.style.textAlign;const indent=Math.max(0,Math.min(6,Number(el.dataset.indent)||0));
            if(['left','center','right','justify'].includes(align)||indent)paragraphMarker=align==='left'&&!indent?'':`[para=${['center','right','justify'].includes(align)?align:'left'},${indent}]`;
            if(tag==='H1'||tag==='H2'||tag==='H3')prefix='## ';
            else if(tag==='H4'||tag==='H5'||tag==='H6')prefix='### ';
            else if(tag==='LI')prefix=list?.ordered?`${++list.index}. `:'- ';
            // A browser may insert a DIV inside a list item; keep its list prefix.
            for(const child of Array.from(el.childNodes))visit(child,next,list);
            flush(lines.length===before);prefix=previous;paragraphMarker=previousParagraph;return;
        }
        for(const child of Array.from(el.childNodes))visit(child,next,list);
    }
    for(const node of Array.from(root.childNodes))visit(node,base);
    flush();return lines.join('\n');
}

function createContentBox(doc:Document,value:string):HTMLDivElement {
    const box=doc.createElement('div');box.dataset.contentBox=value;box.className='pm-rich-content-box';Object.assign(box.style,contentBoxStyle(value));return box;
}

/** Expand a selection to complete paragraphs/headings/lists. One wrapper, not one span per run. */
export function decorateContentBlocks(root:HTMLElement,range:Range,value:string):boolean {
    if(!validDecoration(value)||!root.contains(range.startContainer)||!root.contains(range.endContainer))return false;
    const doc=root.ownerDocument;
    // A caret inside an existing box is enough to edit/remove it. Otherwise select text first.
    const start=range.startContainer.nodeType===1?range.startContainer as HTMLElement:range.startContainer.parentElement;
    const existing=start?.closest<HTMLElement>('[data-content-box]');
    if(range.collapsed&&(!existing||!root.contains(existing)))return false;
    const selected=Array.from(root.childNodes).filter(node=>{
        if(range.collapsed)return node===existing;
        if(!range.intersectsNode(node))return false;
        // Do not include the next block when the selection ends exactly at its first character.
        const contents=doc.createRange();contents.selectNodeContents(node);
        if(range.compareBoundaryPoints(Range.END_TO_START,contents)>=0||range.compareBoundaryPoints(Range.START_TO_END,contents)<=0)return false;
        if(node.contains(range.endContainer)){const prefix=contents.cloneRange();prefix.setEnd(range.endContainer,range.endOffset);if(!prefix.toString().length)return false;}
        if(node.contains(range.startContainer)){const suffix=contents.cloneRange();suffix.setStart(range.startContainer,range.startOffset);if(!suffix.toString().length)return false;}
        return true;
    });
    if(!selected.length)return false;
    const first=selected[0];const anchor=doc.createComment('content-box');root.insertBefore(anchor,first);
    const fragment=doc.createDocumentFragment();
    for(const node of selected){
        if(node instanceof HTMLElement&&node.dataset.contentBox){fragment.append(...Array.from(node.childNodes));node.remove();}
        else if(node.nodeType===3){const paragraph=doc.createElement('p');paragraph.append(node);fragment.append(paragraph);}
        else fragment.append(node);
    }
    // Reapplying converts old per-run highlights to a single box without removing bold/italic/size.
    for(const span of Array.from(fragment.querySelectorAll<HTMLElement>('[data-decoration]'))){span.replaceWith(...Array.from(span.childNodes));}
    if(value===emptyDecoration)anchor.replaceWith(fragment);
    else{const box=createContentBox(doc,value);box.append(fragment);anchor.replaceWith(box);}
    return true;
}

/** A figure is one fixed item in the editor. Its saved lines are changed in the panel under the toolbar. */
export function createEditorFigure(doc:Document,source:string):HTMLDivElement {
    const wrapper=doc.createElement('div');wrapper.className='pm-rich-editor-figure';wrapper.contentEditable='false';wrapper.dataset.richFigure=source;
    const figure=figureAt(source.split('\n'),0);if(!figure)return wrapper;
    const add=(parent:HTMLElement,tag:string,text='')=>{const element=doc.createElement(tag);element.textContent=inlinePieces(text).filter(piece=>!piece.markup).map(piece=>piece.text).join('');parent.append(element);return element;};
    add(wrapper,'small',{table:'Table',chart:'Bar chart',flow:'Process',stat:'Statistic',picture:'Suggested picture'}[figure.kind]);
    if(figure.kind==='table'){
        const table=add(wrapper,'table');
        for(const [index,row] of [figure.head,...figure.rows].entries()){const line=add(table,'tr');for(const cell of row)add(line,index?'td':'th',cell);}
    }
    if(figure.kind==='chart'||figure.kind==='flow'){
        if(figure.title)add(wrapper,'strong',figure.title);
        const list=add(wrapper,figure.kind==='flow'?'ol':'ul');
        for(const item of figure.kind==='flow'?figure.steps:figure.bars.map(bar=>`${bar.label}: ${bar.value}`))add(list,'li',item);
    }
    if(figure.kind==='stat'){add(wrapper,'strong',figure.value);add(wrapper,'span',figure.label);if(figure.source)add(wrapper,'span',`Source: ${figure.source}`);}
    if(figure.kind==='picture')add(wrapper,'span',figure.text);
    return wrapper;
}

export function createEditorImage(doc:Document,image:RichImage):HTMLSpanElement {
    const wrapper=doc.createElement('span');wrapper.className='pm-rich-editor-image';wrapper.contentEditable='false';wrapper.dataset.richImage='true';wrapper.dataset.url=image.url;wrapper.dataset.width=String(image.width);wrapper.dataset.alt=image.alt;wrapper.style.width=`${image.width}%`;
    const img=doc.createElement('img');img.src=applicationUrl(image.url);img.alt=image.alt;img.draggable=false;wrapper.append(img);
    const handle=doc.createElement('span');handle.className='pm-rich-image-handle';handle.setAttribute('aria-hidden','true');wrapper.append(handle);return wrapper;
}
export function readEditorImage(el:HTMLElement):RichImage|null {return parseRichImage(imageToken({url:el.dataset.url??'',width:Number(el.dataset.width)||100,alt:el.dataset.alt??''}));}
