import { contentBoxLines, contentBoxStyle, inlinePieces, richFontSizes, decorationFromClasses, decorationStyle, validDecoration, emptyDecoration, type RichFontSize } from '../../learning/readingFormattingRanges';

type Style = {bold:boolean;italic:boolean;size?:RichFontSize;decoration?:string};
const base:Style={bold:false,italic:false};
const blocks=new Set(['P','DIV','H1','H2','H3','H4','H5','H6','LI','UL','OL','BLOCKQUOTE']);

/** Construct DOM nodes from trusted tags and escaped text, never from HTML strings. */
export function renderEditor(root:HTMLElement,value:string) {
    const doc=root.ownerDocument;const fragment=doc.createDocumentFragment();let list:HTMLElement|null=null;let box:HTMLElement|null=null;let boxSpec:string|undefined;
    for(const line of contentBoxLines(value)){
        const decorated=line;let block:HTMLElement;
        if(decorated.decoration!==boxSpec){list=null;box=null;boxSpec=decorated.decoration;if(boxSpec){box=createContentBox(doc,boxSpec);fragment.append(box);}}
        const parent=box??fragment;
        if(line.kind==='ul'||line.kind==='ol'){
            if(!list||list.tagName.toLowerCase()!==line.kind){list=doc.createElement(line.kind);parent.append(list);}
            block=doc.createElement('li');list.append(block);
        }else{list=null;block=doc.createElement(line.kind);parent.append(block);}
        for(const piece of inlinePieces(decorated.text)){
            if(piece.markup)continue;
            let child:Node=doc.createTextNode(piece.text);
            const wrap=(tag:string)=>{const element=doc.createElement(tag);element.append(child);child=element;return element;};
            if(piece.classes.includes('pm-reading-bold'))wrap('strong');
            if(piece.classes.includes('pm-reading-italic'))wrap('em');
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
    if(style.size)result=`[size=${style.size}]${result}[/size]`;
    if(style.decoration && style.decoration!==emptyDecoration)result=`[decor=${style.decoration}]${result}[/decor]`;
    return result;
}

/** Serialize browser editing commands back to the existing string-based storage. */
export function serializeEditor(root:HTMLElement):string {
    const lines:string[]=[];let runs:{text:string;style:Style}[]=[];
    let prefix='';let boxSpec:string|undefined;
    const flush=(force=false)=>{
        if(!runs.length&&!force)return;
        let line=runs.map(run=>formatted(run.text,run.style)).join('');
        if(!prefix&&/^(?:#{2,3} |- |\d+\. )/.test(line))line=`\\${line}`;
        lines.push(prefix+(boxSpec&&(line||prefix)?`[box=${boxSpec}]`:'')+line);runs=[];
    };
    const append=(text:string,style:Style)=>{
        const parts=text.replace(/\u00a0/g,' ').split('\n');
        for(let i=0;i<parts.length;i++){
            if(i)flush(true);if(!parts[i])continue;
            const last=runs.at(-1);
            if(last&&last.style.bold===style.bold&&last.style.italic===style.italic&&last.style.size===style.size&&last.style.decoration===style.decoration)last.text+=parts[i];
            else runs.push({text:parts[i],style});
        }
    };
    function visit(node:Node,style:Style,list?:{ordered:boolean;index:number}){
        if(node.nodeType===3){append(node.textContent??'',style);return;}
        if(node.nodeType!==1)return;
        const el=node as HTMLElement;const tag=el.tagName;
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
            flush();const before=lines.length,previous=prefix;
            if(tag==='H1'||tag==='H2'||tag==='H3')prefix='## ';
            else if(tag==='H4'||tag==='H5'||tag==='H6')prefix='### ';
            else if(tag==='LI')prefix=list?.ordered?`${++list.index}. `:'- ';
            // A browser may insert a DIV inside a list item; keep its list prefix.
            for(const child of Array.from(el.childNodes))visit(child,next,list);
            flush(lines.length===before);prefix=previous;return;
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
