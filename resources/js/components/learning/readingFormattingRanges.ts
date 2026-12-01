export const richFontSizes = [12, 14, 16, 18, 20, 24, 32] as const;
export type RichFontSize = typeof richFontSizes[number];
type Format = {start:number;end:number;className:string};
export type InlinePiece = {start:number;end:number;text:string;classes:string[];markup?:boolean};

/** Restricted inline markup. Only known formatting tokens are interpreted; HTML is always text. */
export function inlinePieces(text:string):InlinePiece[] {
    const pieces:InlinePiece[]=[];
    const token=/\\[\\*#\[\-\d]|\[size=(12|14|16|18|20|24|32)\]|\[b\]|\[i\]|\*{1,3}(?!\*)/g;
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
        pieces.push({start,end,text:text.slice(start,end),classes:[...new Set(classes.filter(name=>!name.startsWith('pm-rich-size-'))),...(size?[size]:[])],markup});
    }
    function parse(start:number,end:number,classes:string[],depth:number){
        if(depth>12){push(start,end,classes);return;}
        let cursor=start;const pattern=new RegExp(token.source,'g');pattern.lastIndex=start;
        for(let m=pattern.exec(text);m&&m.index<end;m=pattern.exec(text)){
            const at=m.index,open=m[0],after=at+open.length;if(after>end)break;
            if(open.startsWith('\\')){push(cursor,at,classes);push(at,at+1,[],true);push(at+1,after,classes);cursor=after;continue;}
            const close=m[1]?'[/size]':open==='[b]'?'[/b]':open==='[i]'?'[/i]':open;
            const stop=closing(close,after,end);
            if(stop<=after||text.slice(after,stop).includes('\n'))continue;
            const styles=m[1]?[`pm-rich-size-${m[1]}`]:open==='***'?['pm-reading-bold','pm-reading-italic']:open==='**'||open==='[b]'?['pm-reading-bold']:['pm-reading-italic'];
            push(cursor,at,classes);push(at,after,[],true);parse(after,stop,[...classes,...styles],depth+1);push(stop,stop+close.length,[],true);
            cursor=stop+close.length;pattern.lastIndex=cursor;
        }
        push(cursor,end,classes);
    }
    parse(0,text.length,[],0);return pieces;
}

export function plainFormattedText(text:string):string {
    return text.split(/\r?\n/).map(line=>inlinePieces(line).filter(piece=>!piece.markup).map(piece=>piece.text).join('')).join('\n');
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
    const result:Format[]=[];let offset=0;
    for(const line of body.split('\n')) {
        const length=Array.from(line).length;const {kind,prefix,text}=richLine(line);
        if(kind==='h3'||kind==='h4')result.push({start:offset,end:offset+prefix.length,className:'pm-reading-markup'},{start:offset+prefix.length,end:offset+length,className:kind==='h4'?'pm-reading-subheading':'pm-lesson-reading-heading'});
        if(kind==='ul')result.push({start:offset,end:offset+1,className:'pm-reading-bullet'});
        let start=offset+prefix.length;
        for(const piece of inlinePieces(text)) {
            const end=start+Array.from(piece.text).length;
            for(const className of piece.markup?['pm-reading-markup']:piece.classes)result.push({start,end,className});
            start=end;
        }
        offset+=length+1;
    }
    return result;
}
