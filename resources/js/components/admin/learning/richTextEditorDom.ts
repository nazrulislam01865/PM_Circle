import { inlinePieces, richFontSizes, richLine, type RichFontSize } from '../../learning/readingFormattingRanges';

type Style = {bold:boolean;italic:boolean;size?:RichFontSize};
const base:Style={bold:false,italic:false};
const blocks=new Set(['P','DIV','H1','H2','H3','H4','H5','H6','LI','UL','OL','BLOCKQUOTE']);

/** Construct DOM nodes from trusted tags and escaped text, never from HTML strings. */
export function renderEditor(root:HTMLElement,value:string) {
    const doc=root.ownerDocument;const fragment=doc.createDocumentFragment();let list:HTMLElement|null=null;
    for(const raw of value.split(/\r?\n/)){
        const line=richLine(raw);let block:HTMLElement;
        if(line.kind==='ul'||line.kind==='ol'){
            if(!list||list.tagName.toLowerCase()!==line.kind){list=doc.createElement(line.kind);fragment.append(list);}
            block=doc.createElement('li');list.append(block);
        }else{list=null;block=doc.createElement(line.kind);fragment.append(block);}
        for(const piece of inlinePieces(line.text)){
            if(piece.markup)continue;
            let child:Node=doc.createTextNode(piece.text);
            const wrap=(tag:string)=>{const element=doc.createElement(tag);element.append(child);child=element;return element;};
            if(piece.classes.includes('pm-reading-bold'))wrap('strong');
            if(piece.classes.includes('pm-reading-italic'))wrap('em');
            const size=piece.classes.filter(name=>name.startsWith('pm-rich-size-')).at(-1);
            if(size){const index=richFontSizes.indexOf(Number(size.slice(13)) as RichFontSize);if(index>=0)wrap('font').setAttribute('size',String(index+1));}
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
    return style;
}
function escapeText(text:string):string {return text.replace(/[\\*\[]/g,character=>`\\${character}`);}
function formatted(text:string,style:Style):string {
    let result=escapeText(text);if(!result)return result;
    if(style.bold&&style.italic)result=`[b][i]${result}[/i][/b]`;
    else if(style.bold)result=`[b]${result}[/b]`;
    else if(style.italic)result=`[i]${result}[/i]`;
    if(style.size)result=`[size=${style.size}]${result}[/size]`;
    return result;
}

/** Serialize browser editing commands back to the existing string-based storage. */
export function serializeEditor(root:HTMLElement):string {
    const lines:string[]=[];let runs:{text:string;style:Style}[]=[];
    let prefix='';
    const flush=(force=false)=>{
        if(!runs.length&&!force)return;
        let line=runs.map(run=>formatted(run.text,run.style)).join('');
        if(!prefix&&/^(?:#{2,3} |- |\d+\. )/.test(line))line=`\\${line}`;
        lines.push(prefix+line);runs=[];
    };
    const append=(text:string,style:Style)=>{
        const parts=text.replace(/\u00a0/g,' ').split('\n');
        for(let i=0;i<parts.length;i++){
            if(i)flush(true);if(!parts[i])continue;
            const last=runs.at(-1);
            if(last&&last.style.bold===style.bold&&last.style.italic===style.italic&&last.style.size===style.size)last.text+=parts[i];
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
