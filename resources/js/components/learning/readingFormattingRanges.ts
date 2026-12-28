import { figureAt, plainFigure } from './richFigures.ts';

/** Only our own course-scoped raster media URLs can be rendered. No HTML or remote images. */
export const editorMediaUrl = /^\/(?:(?:learning\/editor-media\/[1-9]\d*|admin\/learning\/editor-media\/draft)\/(?:public|lesson)|admin\/learning\/ai-courses\/[1-9]\d*\/media)\/[A-Za-z0-9]{40}\.(?:jpg|jpeg|png|webp)$/;
export type RichImage = {url:string;width:number;alt:string};
export function parseRichImage(token:string):RichImage|null {
    const match=/^\[image=([^,\]\n]+),(\d{1,3}),([^\]\n]*)\]$/.exec(token);
    if(!match||!editorMediaUrl.test(match[1]))return null;
    const width=Number(match[2]);if(width<10||width>100||match[3].length>2400)return null;
    try{return {url:match[1],width,alt:Array.from(decodeURIComponent(match[3])).slice(0,200).join('')};}catch{return null;}
}
export function imageToken(image:RichImage):string {
    // Encode only valid Unicode scalar values, even when an editor splits a surrogate pair.
    const alt=Array.from(image.alt).slice(0,200).join('').replace(/[\uD800-\uDFFF]/gu,'\uFFFD');
    return `[image=${image.url},${Math.max(10,Math.min(100,Math.round(image.width)))},${encodeURIComponent(alt)}]`;
}
export function paragraphFormat(text:string){
    const match=/^\[para=(left|center|right|justify),([0-6])\]/.exec(text);
    return {marker:match?.[0]??'',text:match?text.slice(match[0].length):text,align:(match?.[1]??'left') as 'left'|'center'|'right'|'justify',indent:Number(match?.[2]??0)};
}
export function paragraphStyle(align:ReturnType<typeof paragraphFormat>['align'],indent:number){return {textAlign:align,paddingInlineStart:indent?`${indent*1.5}em`:undefined};}

export const richFontSizes = [12, 14, 16, 18, 20, 24, 32] as const;
export type RichFontSize = typeof richFontSizes[number];
// Only hex colors, bounded border widths and known styles may reach the DOM.
const decorationPattern = /^(?:none|[0-9a-f]{6}),(?:none|[0-9a-f]{6}),(?:none|[0-9a-f]{6}),[0-4],(?:solid|dashed|dotted)$/i;
export const validDecoration = (value:string):boolean => decorationPattern.test(value);
export const emptyDecoration = 'none,none,none,0,solid';
export function decorationStyle(value?:string) {
    if(!value || !validDecoration(value))return undefined;
    const [color,background,border,width,style]=value.split(',');
    const hasBorder=border!=='none'&&width!=='0';
    return {color:color==='none'?undefined:`#${color}`,backgroundColor:background==='none'?undefined:`#${background}`,border:hasBorder?`${width}px ${style} #${border}`:undefined,boxDecorationBreak:hasBorder?'clone' as const:undefined,WebkitBoxDecorationBreak:hasBorder?'clone' as const:undefined};
}
/** A block marker is valid only at the start of a formatted line. */
export function contentBoxLine(text:string) {
    const match=/^\[box=([^\]\n]+)\]/.exec(text);
    if(!match||!validDecoration(match[1])||match[1].toLowerCase()===emptyDecoration)return {marker:'',text,decoration:undefined};
    return {marker:match[0],text:text.slice(match[0].length),decoration:match[1].toLowerCase()};
}
export function contentBoxStyle(value?:string) {
    const style=decorationStyle(value);
    if(!style)return undefined;
    // Pastel presets stay readable in dark mode too. Explicit text colors take precedence.
    const luminance=style.backgroundColor?Array.from({length:3},(_,i)=>parseInt(style.backgroundColor!.slice(1+i*2,3+i*2),16)/255).map(channel=>channel<=0.04045?channel/12.92:((channel+0.055)/1.055)**2.4).reduce((sum,channel,i)=>sum+channel*[0.2126,0.7152,0.0722][i],0):undefined;
    return {color:style.color??(luminance===undefined?undefined:luminance>0.179?'#172033':'#ffffff'),backgroundColor:style.backgroundColor,border:style.border};
}
/** Preserve a content box across blank lines (including separators between saved reading sections). */
export function contentBoxLines(body:string) {
    const lines=body.split('\n').map(raw=>{const line=richLine(raw.replace(/\r$/,''));return {...line,...contentBoxLine(line.text),raw};});
    for(let i=0;i<lines.length;){
        if(lines[i].raw.trim()!==''){i++;continue;}
        const start=i;while(i<lines.length&&lines[i].raw.trim()==='')i++;
        const previous=lines[start-1]?.decoration,next=lines[i]?.decoration;
        if(previous&&previous===next)for(let j=start;j<i;j++)lines[j].decoration=previous;
    }
    return lines;
}
/** Group adjacent decorated lines while retaining the original Unicode offsets. */
export function contentBoxRanges(body:string) {
    const ranges:{start:number;end:number;decoration:string}[]=[];let offset=0;
    for(const line of contentBoxLines(body)) {
        const length=Array.from(line.raw).length;const {decoration}=line;
        const previous=ranges.at(-1);
        if(decoration){
            if(previous?.decoration===decoration&&previous.end===offset-1)previous.end=offset+length;
            else ranges.push({start:offset,end:offset+length,decoration});
        }
        offset+=length+1;
    }
    return ranges;
}
export function decorationFromClasses(classes:string[]) {
    return classes.filter(name=>name.startsWith('pm-rich-decor-')).at(-1)?.slice('pm-rich-decor-'.length);
}
/** Web links in lesson text: http and https only, so no script or relative address can be opened. */
export const richLinkUrl = /^https?:\/\/[^\s[\]<>"]{1,1990}$/i;
export function linkFromClasses(classes:string[]):string|undefined {
    const name=classes.filter(item=>item.startsWith('pm-rich-link-')).at(-1);if(!name)return undefined;
    try{const url=decodeURIComponent(name.slice('pm-rich-link-'.length));return richLinkUrl.test(url)?url:undefined;}catch{return undefined;}
}
type Format = {start:number;end:number;className:string};
export type InlinePiece = {start:number;end:number;text:string;classes:string[];markup?:boolean;image?:RichImage};

/** Restricted inline markup. Only known formatting tokens are interpreted; HTML is always text. */
export function inlinePieces(text:string):InlinePiece[] {
    const pieces:InlinePiece[]=[];
    const token=/\\[\\*#\[\-\d]|\[size=(12|14|16|18|20|24|32)\]|\[decor=((?:none|[0-9a-fA-F]{6}),(?:none|[0-9a-fA-F]{6}),(?:none|[0-9a-fA-F]{6}),[0-4],(?:solid|dashed|dotted))\]|\[(?:b|i|u|s|sup|sub)\]|\[image=[^\]\n]+\]|\[link=(https?:\/\/[^\s[\]<>"]+)\]|\*{1,3}(?!\*)/g;
    function closing(marker:string,from:number,end:number):number {
        let at=text.indexOf(marker,from);
        while(at>=0&&at+marker.length<=end){
            let slash=0;for(let i=at-1;i>=0&&text[i]==='\\';i--)slash++;
            if(slash%2===0&&(!marker.startsWith('*')||(text[at-1]!=='*'&&text[at+marker.length]!=='*')))return at;
            at=text.indexOf(marker,at+marker.length);
        }
        return -1;
    }
    function push(start:number,end:number,classes:string[],markup=false){
        if(end<=start)return;
        const size=classes.filter(name=>name.startsWith('pm-rich-size-')).at(-1);
        const decoration=decorationFromClasses(classes);
        pieces.push({start,end,text:text.slice(start,end),classes:[...new Set(classes.filter(name=>!name.startsWith('pm-rich-size-')&&!name.startsWith('pm-rich-decor-'))),...(size?[size]:[]),...(decoration?[`pm-rich-decor-${decoration}`]:[])],markup});
    }
    function parse(start:number,end:number,classes:string[],depth:number){
        if(depth>12){push(start,end,classes);return;}
        let cursor=start;const pattern=new RegExp(token.source,'g');pattern.lastIndex=start;
        for(let m=pattern.exec(text);m&&m.index<end;m=pattern.exec(text)){
            const at=m.index,open=m[0],after=at+open.length;if(after>end)break;
            if(open.startsWith('\\')){push(cursor,at,classes);push(at,at+1,[],true);push(at+1,after,classes);cursor=after;continue;}
            if(open.startsWith('[image=')){
                const image=parseRichImage(open);if(!image)continue;
                push(cursor,at,classes);pieces.push({start:at,end:after,text:open,classes:['pm-reading-inline-image'],image});cursor=after;continue;
            }
            const extra:Record<string,string>={'[u]':'pm-reading-underline','[s]':'pm-reading-strike','[sup]':'pm-reading-sup','[sub]':'pm-reading-sub'};
            const close=m[3]?'[/link]':m[1]?'[/size]':m[2]?'[/decor]':open==='[b]'?'[/b]':open==='[i]'?'[/i]':extra[open]?`[/${open.slice(1)}`:open;
            const stop=closing(close,after,end);
            if(stop<=after||text.slice(after,stop).includes('\n'))continue;
            if(m[3]&&!richLinkUrl.test(m[3]))continue;
            const styles=m[3]?[`pm-rich-link-${encodeURIComponent(m[3])}`]:m[1]?[`pm-rich-size-${m[1]}`]:m[2]?[`pm-rich-decor-${m[2].toLowerCase()}`]:extra[open]?[extra[open]]:open==='***'?['pm-reading-bold','pm-reading-italic']:open==='**'||open==='[b]'?['pm-reading-bold']:['pm-reading-italic'];
            push(cursor,at,classes);push(at,after,[],true);parse(after,stop,[...classes,...styles],depth+1);push(stop,stop+close.length,[],true);
            cursor=stop+close.length;pattern.lastIndex=cursor;
        }
        push(cursor,end,classes);
    }
    parse(0,text.length,[],0);return pieces;
}

export function plainFormattedText(text:string):string {
    const lines=text.split(/\r?\n/),result:string[]=[];
    for(let i=0;i<lines.length;i++){
        const figure=figureAt(lines,i);
        if(figure){result.push(...plainFigure(figure));i+=figure.length-1;}
        else result.push(plainLine(lines[i]));
    }
    return result.join('\n');
}
function plainLine(line:string):string {
    return [line].map(line=>{const {prefix,text}=richLine(line);return inlinePieces(prefix+paragraphFormat(contentBoxLine(text).text).text).filter(piece=>!piece.markup).map(piece=>piece.image?piece.image.alt:piece.text).join('');}).join('\n');
}

export function richLine(line:string):{kind:'h3'|'h4'|'ul'|'ol'|'p';prefix:string;text:string} {
    const prefix=line.match(/^(?:#{2,3} |- |\d+\. )/)?.[0]??'';
    return {kind:prefix==='## '?'h3':prefix==='### '?'h4':prefix==='- '?'ul':prefix?'ol':'p',prefix,text:line.slice(prefix.length)};
}

/** Keep original encoding for untouched lines (including old Markdown and note offsets). */
export function preserveRichTextSource(source:string,previous:string,next:string):string {
    const original=source.split(/\r?\n/),before=previous.split('\n'),after=next.split('\n');
    if(original.length!==before.length)return next;
    const available=new Map<string,string[]>();
    for(let i=0;i<before.length;i++){
        const entries=available.get(before[i])??[];entries.push(original[i]);available.set(before[i],entries);
    }
    return after.map(line=>available.get(line)?.shift()??line).join('\n');
}

/** Offsets are Unicode code points, matching the existing annotation contract. */
export function readingFormattingRanges(body:string):Format[] {
    const result:Format[]=[];let offset=0;const figures=figureRanges(body);
    for(const line of body.split('\n')) {
        const length=Array.from(line).length;
        const figure=figures.find(item=>item.start<=offset&&offset<item.end);
        if(figure){if(figure.start===offset)result.push({start:figure.start,end:figure.end,className:'pm-reading-figure'});offset+=length+1;continue;}
        const {kind,prefix,text}=richLine(line);
        if(kind==='h3'||kind==='h4')result.push({start:offset,end:offset+prefix.length,className:'pm-reading-markup'},{start:offset+prefix.length,end:offset+length,className:kind==='h4'?'pm-reading-subheading':'pm-lesson-reading-heading'});
        if(kind==='ul')result.push({start:offset,end:offset+1,className:'pm-reading-bullet'});
        const box=contentBoxLine(text);
        let start=offset+prefix.length;
        if(box.marker){result.push({start,end:start+box.marker.length,className:'pm-reading-markup'});start+=box.marker.length;}
        const paragraph=paragraphFormat(box.text);
        if(paragraph.marker){result.push({start,end:start+paragraph.marker.length,className:'pm-reading-markup'});start+=paragraph.marker.length;}
        for(const piece of inlinePieces(paragraph.text)) {
            const end=start+Array.from(piece.text).length;
            for(const className of piece.markup?['pm-reading-markup']:piece.classes)result.push({start,end,className});
            start=end;
        }
        offset+=length+1;
    }
    return result;
}

/** Source ranges of tables, charts and other figures, with the blank lines that follow them. */
export function figureRanges(body:string) {
    const lines=body.split('\n'),result:{start:number;end:number;source:string}[]=[];let offset=0;
    for(let i=0;i<lines.length;){
        const figure=figureAt(lines,i),start=offset,first=i;let end=i+1;
        if(figure){end=i+figure.length;while(end<lines.length&&lines[end].trim()==='')end++;}
        for(;i<end;i++)offset+=Array.from(lines[i]).length+1;
        if(figure)result.push({start,end:Math.min(offset,Array.from(body).length),source:lines.slice(first,first+figure.length).join('\n')});
    }
    return result;
}

/** Ranges retain canonical source offsets for learner annotations. */
export function readingParagraphRanges(body:string) {
    let offset=0;const result:{start:number;end:number;align:ReturnType<typeof paragraphFormat>['align'];indent:number}[]=[];
    for(const raw of body.split('\n')){const length=Array.from(raw).length;const format=paragraphFormat(contentBoxLine(richLine(raw).text).text);if(format.marker)result.push({start:offset,end:offset+length+1,align:format.align,indent:format.indent});offset+=length+1;}
    return result;
}
